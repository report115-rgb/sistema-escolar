import assert from 'node:assert/strict';
import test from 'node:test';
import webPush from 'web-push';
import {matrizPushAction,publishMatrizPush,publishConsultantEnrollment} from '../server/matriz-push.mjs';

function fixture() {
 const rows = new Map();
 const queries = [];
 const snapshot = key => ({exists:rows.has(key),data:()=>rows.get(key)});
 const db = {
  collection(name) {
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
     return {get:async()=>({empty:true})};
    },
    get:async()=>({empty:![...rows.keys()].some(key=>key.startsWith(name+'/'))})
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
