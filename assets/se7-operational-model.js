const inactive=/^(cancelad[oa]|transferid[oa]|trancad[oa]|inativ[oa]|conclu[ií]d[oa])$/i;
export function eventTime(value){
 if(typeof value?.toMillis==='function')return value.toMillis();
 if(value instanceof Date)return +value||0;
 if(typeof value!=='string'||!value)return 0;
 const m=value.match(/^(\d{2})\/(\d{2})\/(\d{4})$/);
 const date=m?m[3]+'-'+m[2]+'-'+m[1]:value;
 const time=Date.parse(/^\d{4}-\d{2}-\d{2}$/.test(date)?date+'T12:00:00-03:00':date);
 return Number.isFinite(time)?time:0;
}
export function operationalIssues({students,courses,invoices,documentQueue,canReview,canFinance}){
 const roster=new Map(students.map(s=>[s.id,s])),catalogue=new Map(courses.map(c=>[String(c.id),c]));
 const docs=canReview?documentQueue.flatMap(({aluno,pendentes})=>pendentes.map(({tipo,info})=>({
  id:aluno.id,name:aluno.fullname,kind:'document',detail:tipo.label,at:eventTime(info.submittedAt)
 }))):[];
 const enrollment=canReview?students.flatMap(s=>{
  const c=catalogue.get(String(s.courseId));
  if(!s.id||s.legacyStudent||inactive.test(String(s.status||'').trim()))return [];
  const preparing=s.enrollmentDate&&!s.enrollmentRegisteredAt&&!s.se7AuthUid;
  const inPerson=c&&(c.ejaMode==='modular'?c.modularDelivery==='presencial':!c.ejaMode&&(/t[eé]cnico/i.test(c.nivel||'')||/\bt[eé]cnic[oa]\b/i.test(c.name||'')));
  const needsClass=inPerson&&!String(s.classId||'').trim();
  if(!preparing&&!needsClass)return [];
  return [{id:s.id,name:s.fullname,kind:'enrollment',detail:preparing?'Preparação do cadastro pendente':'Aguardando vínculo com turma',at:eventTime(s.createdAt||s.enrollmentDate)}];
 }):[];
 const billing=canFinance?invoices.flatMap(invoice=>{
  const student=roster.get(invoice.studentId||invoice.alunoId);
  if(invoice.asaasReview!==true||!student)return [];
  return [{id:student.id,name:student.fullname,kind:'finance',detail:invoice.description||invoice.descricao||'Cobrança Asaas',at:eventTime(invoice.asaasUpdatedAt||invoice.updatedAt)}];
 }):[];
 return [...docs,...enrollment,...billing].sort((a,b)=>(a.at||Infinity)-(b.at||Infinity)||String(a.name||'').localeCompare(String(b.name||''),'pt-BR'));
}
export function enrollmentTimeline(student,invoices,subjects=[]){
 const events=[];
 const add=(kind,label,detail,at)=>events.push({kind,label,detail,at:eventTime(at)});
 const enrolled=student.enrollmentRegisteredAt||student.enrollmentDate||student.createdAt;
 if(enrolled)add('Matrícula',student.enrollmentRegisteredAt?'Matrícula registrada':'Data de matrícula',student.code||'',enrolled);
 const history=Array.isArray(student.enrollmentHistory)?student.enrollmentHistory:[];
 const types={reativacao:'Reativação',transferencia:'Transferência',cancelamento:'Cancelamento',trancamento:'Trancamento'};
 for(const item of [...history,...(student.enrollmentRequest&&!history.some(h=>h.id===student.enrollmentRequest.id)?[student.enrollmentRequest]:[])]){
  add('Matrícula',types[item.type]||'Movimentação cadastral',[item.state||item.newStatus,item.reason,item.actor?.name].filter(Boolean).join(' · '),item.createdAt||item.date);
 }
 for(const [key,doc] of Object.entries(student.documentos||{})){
  if(!doc||typeof doc!=='object')continue;
  const name=doc.label||doc.typeLabel||doc.tipo||key.replace(/[_-]+/g,' ');
  if(doc.submittedAt||doc.submissionId||doc.driveUrl||doc.fileUrl)add('Documentos','Documento enviado',name,doc.submittedAt);
  const reviews=Array.isArray(doc.reviewHistory)?doc.reviewHistory:[];
  if(reviews.length){
   for(const review of reviews)if(review.status)add('Documentos','Análise de documento',name+' · '+review.status,review.reviewedAt);
  }else if(['Aprovado','Reprovado'].includes(doc.status))add('Documentos','Análise de documento',name+' · '+doc.status,doc.reviewedAt);
 }
 for(const invoice of invoices){
  const label=invoice.description||invoice.descricao||'Cobrança';
  if(invoice.dataPagamento||invoice.paymentDate)add('Financeiro','Pagamento registrado',label,invoice.dataPagamento||invoice.paymentDate);
  if(invoice.renegotiationId||invoice.renegotiationMethod||/acordo|proposta/i.test(label))
   add('Financeiro','Acordo ou proposta registrada',label,invoice.criadoEm||invoice.createdAt);
 }
 const payment=student.partnerFinance,activation=student.ejaModularActivation;
 if(payment?.paymentState==='confirmed')add('Financeiro','Primeiro pagamento confirmado','',payment.firstPaymentConfirmedDate);
 if(activation?.confirmed===true)add('Acadêmico','Acesso acadêmico liberado','EJA Modular',activation.firstPaymentConfirmedDate);
 else if(student.controleEJA?.apostilaAtiva===true)add('Acadêmico','Material de estudo liberado','EJA Prova Única',payment?.firstPaymentConfirmedDate);
 const result=student.ejaResult;
 if(result)add('Acadêmico','Resultado da avaliação online',result.grade==null?'':'Nota '+result.grade,result.finishedAt||result.completedAt||result.at);
 const names=new Map(subjects.map(s=>[String(s.id),s.name]));
 for(const [id,grade] of Object.entries(student.grades||{})){
  if(!grade||typeof grade!=='object')continue;
  const name=names.get(id)||grade.subject||grade.disciplina||id;
  const final=grade.final!==''&&grade.final!=null?' · Nota final '+grade.final:'';
  const exam=grade.avaliacao!==''&&grade.avaliacao!=null?' · Avaliação '+grade.avaliacao:'';
  const activity=grade.atividade!==''&&grade.atividade!=null?' · Atividade '+grade.atividade:'';
  if(exam||final||activity)add('Acadêmico',grade.examCorrectedAt?'Prova corrigida':'Nota registrada',name+(final||exam||activity),grade.examCorrectedAt||grade.updatedAt);
 }
 return events.sort((a,b)=>b.at-a.at);
}
export function partnerEnrollmentProgress(student,mode,modularActive=false){
 const state=student.partnerFinance?.paymentState;
 const paymentConfirmed=state==='confirmed';
 const paymentPending=state==='pending';
 const enable=mode==='prova-unica'||(mode==='modular'&&modularActive);
 const active=!inactive.test(String(student.status||'').trim());
 const accessReleased=Boolean(paymentConfirmed&&enable&&active&&!student.portalBlocked);
 return {paymentConfirmed,paymentPending,accessReleased,awaitingRelease:paymentConfirmed&&active&&!accessReleased};
}
