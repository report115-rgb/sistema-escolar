
import test from 'node:test';
import assert from 'node:assert/strict';
import {operationalIssues,enrollmentTimeline,partnerEnrollmentProgress} from '../assets/se7-operational-model.js';

test('pendências consideram permissões, envios aguardando análise e modalidade da matrícula',()=>{
 const base={id:'tec',fullname:'Aluno fictício',courseId:'tecnico',enrollmentDate:'2026-12-19',status:'Ativo',se7AuthUid:'acesso'};
 const students=[base,{...base,id:'online',courseId:'online'},{...base,id:'cancelado',status:'Cancelado'}];
 const courses=[{id:'tecnico',nivel:'Técnico'},{id:'online',ejaMode:'modular',modularDelivery:'online'}];
 const documentQueue=[{aluno:base,pendentes:[{tipo:{label:'Identidade'},info:{submittedAt:'2026-12-20T12:00:00Z'}}]}];
 const invoices=[{studentId:'tec',asaasReview:true},{studentId:'fora-do-polo',asaasReview:true},{studentId:'tec',status:'ATRASADO'}];
 const args={students,courses,invoices,documentQueue};
 assert.deepEqual(operationalIssues({...args,canReview:true,canFinance:false}).map(({kind,id})=>[kind,id]),
  [['enrollment','tec'],['document','tec']]);
 assert.deepEqual(operationalIssues({...args,canReview:false,canFinance:true}).map(({kind,id})=>[kind,id]),[['finance','tec']]);
});

test('linha do tempo ordena registros com data e inclui nota histórica sem presumir data',()=>{
 const student={enrollmentDate:'2026-12-10',documentos:{identidade:{submissionId:'doc',submittedAt:'2026-12-12T12:00:00Z',reviewHistory:[{status:'Aprovado',reviewedAt:'2026-12-13T12:00:00Z'}]}},grades:{anatomia:{final:8}},enrollmentHistory:[]};
 const records=enrollmentTimeline(student,[{description:'Primeira parcela',dataPagamento:'14/12/2026'}],[{id:'anatomia',name:'Anatomia'}]);
 assert.deepEqual(records.map(x=>x.label),['Pagamento registrado','Análise de documento','Documento enviado','Data de matrícula','Nota registrada']);
 assert.equal(records.at(-1).at,0);
 assert.equal(records.at(-1).detail,'Anatomia · Nota final 8');
});

test('pagamento confirmado e liberação são etapas distintas no painel do parceiro',()=>{
 const student={status:'Ativo',partnerFinance:{paymentState:'confirmed'}};
 assert.equal(partnerEnrollmentProgress(student,'prova-unica').accessReleased,true);
 assert.equal(partnerEnrollmentProgress(student,'modular',true).accessReleased,true);
 assert.equal(partnerEnrollmentProgress(student,'modular',false).awaitingRelease,true);
 assert.equal(partnerEnrollmentProgress({...student,portalBlocked:true},'prova-unica').awaitingRelease,true);
 assert.equal(partnerEnrollmentProgress({...student,status:'Cancelado'},'prova-unica').awaitingRelease,false);
 assert.equal(partnerEnrollmentProgress({},'prova-unica').paymentPending,false);
});
