import test from 'node:test';import assert from 'node:assert/strict';import {createHmac} from 'node:crypto';
import {submitDocument,reviewDocument,submissionSignature} from '../server/document-drive-review.mjs';
const secret='se7-test-secret-only-01234567890123456789';
function fixture(){const data=new Map([['students/s',{fullname:'Aluna Teste',code:'MAT-001',courseId:'c',classId:'g',poloId:'p',poloName:'Colares',documentos:{rg_cnh:{status:'Pendente',submissionId:'sub1',fileName:'rg.pdf',driveUrl:'https://drive.google.com/file/d/file1/view'}}}],['config/institution',{gdriveUrl:'https://script.google.com/macros/s/test/exec'}],['courses/c',{name:'Técnico'}],['classes/g',{name:'TEC-001',poloId:'p'}]]);const patch=(p,d)=>{let row=structuredClone(data.get(p)||{});for(const [k,v]of Object.entries(d)){const parts=k.split('.');let target=row;for(const part of parts.slice(0,-1)){target[part]=target[part]||{};target=target[part];}target[parts.at(-1)]=structuredClone(v);}data.set(p,row);};const doc=p=>({path:p,get:async()=>({exists:data.has(p),data:()=>structuredClone(data.get(p))}),set:async v=>data.set(p,structuredClone(v)),update:async v=>patch(p,v)});return {data,collection:c=>({doc:id=>doc(c+'/'+id)}),runTransaction:async fn=>fn({get:r=>r.get(),set:(r,v)=>r.set(v),update:(r,v)=>r.update(v)})};}
const master={uid:'m',role:'master'},sec={uid:'sec',role:'secretaria',profile:{poloId:'p',nome:'Secretária'}};
const body=db=>({studentId:'s',type:'rg_cnh',status:'Aprovado',expected:submissionSignature(db.data.get('students/s').documentos.rg_cnh)});
function remote(calls){return async(url,options)=>{const envelope=JSON.parse(options.body);assert.equal(envelope.signature,createHmac('sha256',secret).update(envelope.payload).digest('base64url'));const p=JSON.parse(envelope.payload);calls.push(p);return {ok:true,json:async()=>({status:'sucesso',operationId:p.operationId,fileId:p.fileId,decision:p.status})};};}
test('aprovação move via chamada assinada, mantém URL e autoria; repetição não duplica',async()=>{const db=fixture(),b=body(db),calls=[];const r=await reviewDocument(db,b,sec,{secret,request:remote(calls)});assert.equal(r.document.status,'Aprovado');assert.equal(r.document.driveState,'approved');assert(r.document.driveUrl);assert.equal(r.document.reviewedBy.uid,'sec');assert.equal(calls[0].nomeCurso,'Técnico');assert.equal(calls[0].studentId,'s');await reviewDocument(db,b,sec,{secret,request:remote(calls)});assert.equal(calls.length,1);assert.deepEqual(db.data.get('students/s').documentReviewLocks,{});});
test('reprovação guarda motivo e remove links ativos',async()=>{const db=fixture(),b={...body(db),status:'Reprovado',reason:'Documento ilegível'};const r=await reviewDocument(db,b,master,{secret,request:remote([])});assert.equal(r.document.status,'Reprovado');assert.equal(r.document.motivoReprovacao,'Documento ilegível');assert.equal(r.document.driveUrl,'');assert.equal(r.document.fileUrl,'');assert.equal(r.document.reviewHistory[0].url,'');});
test('falha do Drive mantém pendente e bloqueia substituição até repetir a decisão',async()=>{const db=fixture(),b=body(db);await assert.rejects(reviewDocument(db,b,master,{secret,request:async()=>{throw Error('timeout')}}),e=>e.status===503);assert.equal(db.data.get('students/s').documentos.rg_cnh.status,'Pendente');await assert.rejects(submitDocument(db,{studentId:'s',type:'rg_cnh',fileName:'novo.pdf',url:'https://drive.google.com/file/d/other/view'},master),e=>e.status===409);await assert.rejects(reviewDocument(db,{...b,status:'Reprovado',reason:'Outro'},master,{secret,request:remote([])}),e=>e.status===409);await reviewDocument(db,b,master,{secret,request:remote([])});assert.equal(db.data.get('students/s').documentos.rg_cnh.status,'Aprovado');});
test('restrições de perfil, polo, versão e chave impedem operação no Drive',async()=>{for(const u of [{role:'aluno'},{role:'professor'},{role:'secretaria',profile:{poloId:'outro'}}]){const db=fixture();await assert.rejects(reviewDocument(db,body(db),u,{secret,request:remote([])}),e=>e.status===403);}const db=fixture();await assert.rejects(reviewDocument(db,{...body(db),expected:'alterado'},master,{secret,request:remote([])}),e=>e.status===409);await assert.rejects(reviewDocument(db,body(db),master,{secret:'',request:remote([])}),e=>e.status===503);await assert.rejects(reviewDocument(db,{...body(db),status:'Reprovado'},master,{secret,request:remote([])}),e=>e.status===400);});
test('novo envio após reprovação preserva histórico e fica pendente',async()=>{const db=fixture();await reviewDocument(db,{...body(db),status:'Reprovado',reason:'Ilegível'},master,{secret,request:remote([])});const r=await submitDocument(db,{type:'rg_cnh',fileName:'novo.pdf',url:'https://drive.google.com/file/d/newfile/view'},{role:'aluno',studentId:'s'});assert.equal(r.document.status,'Pendente');assert.equal(r.document.reviewHistory.length,1);assert.equal(r.document.reviewHistory[0].motivo,'Ilegível');});

test('distingue chave recusada pelo Apps Script de falha genérica sem liberar a análise',async()=>{
 const db=fixture(),b=body(db);
 const response=async()=>({ok:true,status:200,json:async()=>({status:'erro',mensagem:'Assinatura inválida.'})});
 await assert.rejects(reviewDocument(db,b,master,{secret,request:response}),
  error=>error.status===503&&error.message.includes('chaves de análise do Matriz e do Apps Script'));
 assert.equal(db.data.get('students/s').documentos.rg_cnh.status,'Pendente');
 assert.equal(db.data.get('students/s').documentos.rg_cnh.analysisPending.status,'Aprovado');
});

test('não confirma uma resposta do Drive referente a outra operação',async()=>{
 const db=fixture(),b=body(db);
 const response=async()=>({ok:true,status:200,json:async()=>({status:'sucesso',operationId:'outra',fileId:'file1',decision:'Aprovado'})});
 await assert.rejects(reviewDocument(db,b,master,{secret,request:response}),{status:503});
 assert.equal(db.data.get('students/s').documentos.rg_cnh.status,'Pendente');
});

test('envia a análise assinada em ASCII e preserva os nomes após ler o JSON',async()=>{
 const db=fixture(),student=db.data.get('students/s'),calls=[];
 student.fullname='João de Sá';
 const request=async(url,options)=>{
  const envelope=JSON.parse(options.body);
  assert.match(envelope.payload,/^[\x00-\x7f]+$/);
  return remote(calls)(url,options);
 };
 await reviewDocument(db,body(db),master,{secret,request});
 assert.equal(calls[0].nomeAluno,'João de Sá');
 assert.equal(calls[0].nomeCurso,'Técnico');
});

test('retomada pode trocar uma decisão pendente sem analisar outro documento',async()=>{
 const db=fixture();
 const student=db.data.get('students/s');
 student.documentos.cpf={status:'Pendente',submissionId:'sub2',fileName:'cpf.pdf',driveUrl:'https://drive.google.com/file/d/file2/view'};
 const b={...body(db),status:'Reprovado',reason:'Ilegível'};
 await assert.rejects(reviewDocument(db,b,master,{secret,request:async()=>{throw Error('rede');}}),{status:503});
 const calls=[];
 const result=await reviewDocument(db,{...b,status:'Aprovado',reconsider:true},master,{secret,request:remote(calls)});
 assert.equal(result.document.status,'Aprovado');
 assert.deepEqual(calls.map(({type,fileId,status})=>({type,fileId,status})),[{type:'rg_cnh',fileId:'file1',status:'Aprovado'}]);
 assert.equal(db.data.get('students/s').documentos.cpf.status,'Pendente');
 await assert.rejects(reviewDocument(db,{...b,reconsider:true},master,{secret,request:remote(calls)}),{status:409});
});

test('decisão recusada pelo Drive preserva a análise pendente original',async()=>{
 const db=fixture(),initial={...body(db),status:'Reprovado',reason:'Ilegível'};
 await assert.rejects(reviewDocument(db,initial,master,{secret,request:async()=>{throw Error('rede');}}),{status:503});
 const request=async()=>({ok:true,json:async()=>({status:'erro',mensagem:'Documento já analisado em outra operação.'})});
 await assert.rejects(reviewDocument(db,{...initial,status:'Aprovado',reconsider:true},master,{secret,request}),{status:503});
 assert.deepEqual(db.data.get('students/s').documentos.rg_cnh.analysisPending,{status:'Reprovado',reason:'Ilegível'});
});
