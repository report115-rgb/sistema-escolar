import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import webPush from 'web-push';
import {matrizPushAction,publishMatrizPush,publishMatrizPayment,publishConsultantEnrollment,publishConsultantPayout} from '../server/matriz-push.mjs';

function fixture() {
 const rows = new Map();
 const queries = [];
 const snapshot = key => ({exists:rows.has(key),data:()=>rows.get(key)});
 const db = {
  collection(name) {
   const docs = () => [...rows].filter(([key])=>key.startsWith(name+'/'))
    .map(([key,value])=>({id:key.split('/').at(-1),data:()=>value}));
   return {
    doc(id) {
     const key = name + '/' + id;
     return {key,get:async()=>snapshot(key),set:async data=>rows.set(key,data),
      create:async data=>{
       if (rows.has(key)) throw Object.assign(new Error('duplicate'),{code:6});
       rows.set(key,data);
      }};
    },
    where(field,operator,value){
     queries.push({name,field,operator,value});
     return {get:async()=>({empty:true}),limit:()=>({
      get:async()=>({docs:docs().filter(doc=>doc.data()[field]===value)})
     })};
    },
    orderBy:()=>({limit:()=>({get:async()=>({docs:docs()})})}),
    get:async()=>({empty:!docs().length,docs:docs()})
   };
  },
  runTransaction:async callback=>callback({
   get:ref=>ref.get(),create:(ref,data)=>rows.set(ref.key,data),delete:ref=>rows.delete(ref.key)
  })
 };
 return {db,rows,queries};
}

test('Web Push guarda a inscrição por dispositivo e expõe apenas a chave pública ao Master',async()=>{
 const {db,rows}=fixture(), master={role:'master',uid:'master-a'}, other={role:'master',uid:'master-b'};
 const action=(user,action,data={})=>matrizPushAction(db,{action:'matriz-push-'+action,...data},user);
 await assert.rejects(action({role:'secretaria'},'key'),{status:403});
 const key=await action(master,'key');
 assert.deepEqual(Object.keys(key),['publicKey']);
 assert.deepEqual(await action(master,'key'),key);

 const {publicKey}=webPush.generateVAPIDKeys();
 const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/example',keys:{p256dh:publicKey,auth:'A'.repeat(22)}};
 await assert.rejects(action(master,'subscribe',{subscription:{...subscription,endpoint:'https://127.0.0.1/'}}),{status:400});
 await action(master,'subscribe',{subscription,path:'/app-aluno.html'});
 assert.equal([...rows.values()].find(row=>row.endpoint)?.path,'/index.html');
 await action(other,'unsubscribe',{endpoint:subscription.endpoint});
 assert.deepEqual(await action(master,'status',{endpoint:subscription.endpoint}),{enabled:true});
 await action(master,'unsubscribe',{endpoint:subscription.endpoint});
 assert.deepEqual(await action(master,'status',{endpoint:subscription.endpoint}),{enabled:false});
});

test('aviso de curso aparece uma vez na central, inclusive sem dispositivo inscrito',async()=>{
 const {db,rows}=fixture();
 await publishMatrizPush(db,{},'course','curso-1','Novo curso cadastrado · Curso A');
 await publishMatrizPush(db,{},'course','curso-1','Repetição');
 await publishMatrizPush(db,{},'payment','pagamento-1');
 const feed=[...rows.entries()].filter(([key])=>key.startsWith('se7MatrizPushEvents/'));
 assert.equal(feed.length,1);
 assert.equal(feed[0][1].title,'Novo curso cadastrado · Curso A');
});

test('inscrições do consultor usam um escopo separado e não dão acesso à central do Master',async()=>{
 const {db,rows}=fixture();
 const consultant={role:'consultor',uid:'consultor_a'},master={role:'master',uid:'master'};
 const {publicKey}=webPush.generateVAPIDKeys();
 const subscription={endpoint:'https://fcm.googleapis.com/fcm/send/example',keys:{p256dh:publicKey,auth:'A'.repeat(22)}};
 await matrizPushAction(db,{action:'matriz-push-subscribe',subscription,path:'/index.html'},consultant);
 const [path,data]=[...rows.entries()][0];
 assert.ok(path.startsWith('se7ConsultantPushSubscriptions/'));
 assert.equal(data.uid,consultant.uid);
 assert.equal(data.path,'/app-consultor.html');
 assert.deepEqual(await matrizPushAction(db,{action:'matriz-push-status',endpoint:subscription.endpoint},master),{enabled:false});
 await assert.rejects(matrizPushAction(db,{action:'matriz-push-feed'},consultant),{status:403});
});

test('push de matrícula usa somente o destinatário do vínculo gravado',async()=>{
 const {db,rows,queries}=fixture();
 rows.set('se7EjaReferrals/matricula-1',{consultantId:'consultor_a'});
 await publishConsultantEnrollment(db,{},'sem_indicacao');
 await publishConsultantEnrollment(db,{},'matricula-1');
 await publishConsultantEnrollment(db,{},'matricula-1');
 assert.deepEqual(queries,[{name:'se7ConsultantPushSubscriptions',field:'uid',operator:'==',value:'consultor_a'}]);
 assert.equal([...rows.keys()].filter(key=>key.startsWith('se7MatrizPushEvents/')).length,0);
});

test('pagamento usa nome do aluno, prova usa nome da avaliação e o worker identifica o Matriz',async t=>{
 const {db,rows}=fixture(),uid=process.env.SE7_MASTER_UID||'qa-master';
 if(!process.env.SE7_MASTER_UID){
  rows.set('se7Staff/'+uid,{perfil:'master',masterAccess:true,teacherId:'teacher'});
  rows.set('teachers/teacher',{active:true});
 }
 rows.set('students/ana',{fullname:'Ana de Teste'});
 rows.set('se7MatrizPushSubscriptions/device',{
  uid,path:'/matriz-se7-index.html',endpoint:'https://fcm.googleapis.com/fcm/send/teste',keys:{}
 });
 const delivered=[];
 t.mock.method(webPush,'sendNotification',async (subscription,payload)=>delivered.push(JSON.parse(payload)));
 const auth={getUser:async()=>({disabled:false})};
 await publishMatrizPayment(db,auth,'pay-test',{alunoId:'ana',alunoNome:'Nome antigo'});
 await publishMatrizPush(db,auth,'exam-ready','exam-test','Prova de Anatomia · Turma 2026/2');
 assert.deepEqual(delivered.map(x=>x.detail),['Ana de Teste','Prova de Anatomia · Turma 2026/2']);
 assert(!JSON.stringify([...rows].filter(([key])=>key.startsWith('se7MatrizPushReceipts/'))).includes('Ana de Teste'));
 const handlers={},notifications=[];
 const self={
  registration:{scope:'https://matriz.example/matriz-se7-index.html',
   showNotification(title,options){notifications.push([title,options.body,options.data.url]);return Promise.resolve();}},
  addEventListener(type,callback){handlers[type]=callback;}
 };
 runInNewContext(readFileSync('matriz-sw.js','utf8'),{self,URL,encodeURIComponent});
 for(const payload of delivered)handlers.push({data:{json:()=>payload},waitUntil:()=>{}});
 assert.deepEqual(notifications,[
  ['SE7 Matriz · Pagamento confirmado','Ana de Teste','/matriz-se7-index.html#aviso=payment'],
  ['SE7 Matriz · Avaliação pronta','Prova de Anatomia · Turma 2026/2','/matriz-se7-index.html#aviso=exam-ready']
 ]);
});

test('repasse pendente aparece na central e o push para o Master é único',async t=>{
 const {db,rows}=fixture(),uid=process.env.SE7_MASTER_UID||'qa-master';
 rows.set('se7Staff/'+uid,{perfil:'master',masterAccess:true,teacherId:'teacher'});
 rows.set('teachers/teacher',{active:true});
 rows.set('se7MatrizPushSubscriptions/device',{
  uid,path:'/matriz-se7-index.html',endpoint:'https://fcm.googleapis.com/fcm/send/teste',keys:{}
 });
 rows.set('se7EjaCommissionRequests/repasse',{
  state:'requested',consultantName:'Consultora de Teste',at:'2026-12-15T12:00:00.000Z',pix:'chave-privada'
 });
 const feed=()=>matrizPushAction(db,{action:'matriz-push-feed'},{role:'master',uid});
 const initialFeed=await feed();
 assert.equal(initialFeed.hasPendingPayouts,true);
 const initial=initialFeed.rows;
 assert.equal(initial.length,1);
 assert.equal(initial[0].title,'Novo repasse Pix solicitado · Consultora de Teste');
 const delivered=[];
 t.mock.method(webPush,'sendNotification',async (_subscription,payload)=>delivered.push(JSON.parse(payload)));
 const auth={getUser:async()=>({disabled:false})};
 await publishConsultantPayout(db,auth,'repasse');
 await publishConsultantPayout(db,auth,'repasse');
 const current=(await feed()).rows;
 assert.deepEqual(current.map(row=>row.id),initial.map(row=>row.id));
 assert.equal(delivered.length,1);
 assert.equal(delivered[0].category,'consultant-payout');
 assert.equal(delivered[0].detail,initial[0].title);
 assert.ok(!JSON.stringify({current,delivered}).includes('chave-privada'));
 rows.get('se7EjaCommissionRequests/repasse').state='paid';
 assert.equal((await feed()).hasPendingPayouts,false);
});
