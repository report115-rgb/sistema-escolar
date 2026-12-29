import {validId} from './security.mjs';

const fail = (status,message) => { throw Object.assign(new Error(message),{status}); };
export const transitionRef = (db,studentId) => db.collection('se7EjaFinancialTransitions').doc(studentId);
export function transitionBillingMessage(transition) {
 if (!transition || transition.billingAuthorized === true) return '';
 return transition.resolution === 'preserve_payments'
  ? 'Revisão concluída sem emissão de novas cobranças.'
  : 'Mudança de modalidade: emissão bloqueada até a revisão financeira.';
}
export async function assertTransitionBilling(db,studentId,read=ref=>ref.get()) {
 const message=transitionBillingMessage((await read(transitionRef(db,studentId))).data());
 if(message)fail(409,message);
}

function amount(row) {
 const value = typeof row.amountCents === 'number' ? row.amountCents/100 : row.amount ?? row.valor ?? row.value;
 if(typeof value === 'number')return Number.isFinite(value)?value:null;
 if(typeof value !== 'string' || !value.trim())return null;
 const raw=value.replace(/^R\$\s*/,'').trim();
 const numeric=Number(raw.includes(',')?raw.replaceAll('.','').replace(',','.'):raw);
 return Number.isFinite(numeric)?numeric:null;
}

function invoiceView(id,row,provider) {
 const asaasId=provider?.paymentId || provider?.asaasId || row.asaasPaymentId || row.paymentId || '';
 return {
  id, source:asaasId||provider?'Asaas':'Matriz',
  amount:amount(row)??(provider?amount(provider):null),
  status:row.status || row.paymentStatus || provider?.status || provider?.paymentStatus || 'Não informado',
  dueDate:row.dueDate || row.vencimento || row.date || provider?.dueDate || '',
  paymentDate:row.dataPagamento || row.paymentDate || provider?.paymentDate || '',
  paymentMethod:row.formaPagamento || row.paymentMethod || '',
  description:row.description || row.descricao || provider?.description || '',
  asaasId
 };
}

export async function reviewEjaTransition(db,body,user) {
 if(user.role!=='master')fail(403,'Acesso restrito ao Master.');
 const studentId=validId(body.studentId),ref=transitionRef(db,studentId);
 if(body.action==='eja-financial-transition-review'){
  const record=await ref.get();
  if(!record.exists)fail(404,'Nenhuma revisão financeira registrada.');
  const transition=record.data();
  if(body.summaryOnly===true)return {transition};
  const [student,modern,legacy,provider]=await Promise.all([
   db.collection('students').doc(studentId).get(),
   db.collection('financeLogs').where('studentId','==',studentId).limit(101).get(),
   db.collection('financeLogs').where('alunoId','==',studentId).limit(101).get(),
   db.collection('se7AsaasInvoices').where('studentId','==',studentId).limit(101).get()
  ]);
  if(!student.exists)fail(404,'Matrícula não encontrada.');
  const local=new Map([...modern.docs,...legacy.docs].map(doc=>[doc.id,doc.data()]));
  const linked=new Map(provider.docs.map(doc=>[doc.id,doc.data()]));
  const byAsaasId=new Map(provider.docs.filter(doc=>doc.data().paymentId).map(doc=>[doc.data().paymentId,doc]));
  const matched=new Set();
  const invoices=[...local].map(([id,row])=>{
   const match=byAsaasId.get(row.asaasPaymentId || row.paymentId);
   const key=linked.has(id)?id:match?.id;
   if(key)matched.add(key);
   return invoiceView(id,row,linked.get(key));
  });
  for(const [id,row] of linked)if(!matched.has(id))invoices.push(invoiceView(id,row,row));
  return {
   transition,student:{fullname:student.data().fullname || student.data().name || '',courseId:student.data().courseId},
   invoices,partial:[modern,legacy,provider].some(result=>result.docs.length>=101)
  };
 }

 const note=String(body.note||'').trim();
 if(note.length>2000)fail(400,'Observação muito longa.');
 const deciding=body.action==='eja-financial-transition-decide';
 if(deciding&&body.decision!=='preserve_payments')fail(400,'Selecione uma decisão de revisão válida.');
 return db.runTransaction(async tx=>{
  const snapshot=await tx.get(ref);
  const transition=snapshot.data();
  if(!transition)fail(404,'Nenhuma revisão financeira registrada.');
  if((deciding||body.expectedCreatedAt!==undefined)&&body.expectedCreatedAt!==transition.createdAt)
   fail(409,'A revisão mudou. Reabra a janela antes de continuar.');
  if(deciding&&transition.status==='reviewed'&&transition.resolution==='preserve_payments')
   return {saved:true,transition};
  if(transition.status!=='awaiting_review')fail(409,'A revisão financeira não está pendente.');
  const now=new Date().toISOString(), actor=user.uid||user.email||'master';
  const changes={reviewNote:deciding&&body.note===undefined?transition.reviewNote||'':note,reviewedAt:now,reviewedBy:actor};
  if(deciding)Object.assign(changes,{status:'reviewed',resolution:'preserve_payments',billingAuthorized:false,resolvedAt:now,resolvedBy:actor});
  tx.update(ref,changes);
  return {saved:true,transition:{...transition,...changes}};
 });
}
