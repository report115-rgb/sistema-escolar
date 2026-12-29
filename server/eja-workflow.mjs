import {transitionBillingMessage,transitionRef} from './eja-financial-transition.mjs';
import {partnerStudentCharge,partnerReschedulePaymentUrl} from './eja-partner-asaas.mjs';
import {scheduleView,schedulingAction} from './eja-reschedule.mjs';
import {readInbox,writeInbox} from './eja-inbox.mjs';
import {isEja,isSingleExam,settings,defaultSettings,currentOffer,contractFor,localDate,windowFor,questionsFor,randomizedQuestions,score,validAnswers,publicAttempt} from './eja-policy.mjs';
import {initialize,queueSecond,processJob,syncPayment} from './eja-billing.mjs';
import {assertStudent} from './polos.mjs';
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const sidFor=(b,u)=>{const id=u.role==='aluno'?u.studentId:b.studentId;if(typeof id!=='string'||!/^[-A-Za-z0-9_:]{1,128}$/.test(id))fail(400,'Aluno inválido.');return id;};
async function authorized(db,sid,u){const s=await db.collection('students').doc(sid).get();if(!s.exists)fail(404,'Aluno não encontrado.');if(u.role==='aluno'){if(u.studentId!==sid||s.data().portalMustChangePassword)fail(403,'Acesso indisponível.');}else if(['master','secretaria','financeiro'].includes(u.role))assertStudent(u,s.data());else fail(403,'Acesso restrito.');return {id:sid,...s.data()};}
async function billingSettings(db){
 const snapshot=await db.collection('config').doc('ejaBilling').get();
 return settings({...defaultSettings(),...snapshot.data()});
}
export async function publicConditions(db){
 const cfg=await billingSettings(db);
 return {active:cfg.active,...currentOffer(cfg)};
}
export async function prepareEnrollment(db,course,data,now=new Date()){if(!isSingleExam(course))return null;const cfg=await billingSettings(db);if(!cfg.active)return null;return contractFor({paymentMode:data.ejaPaymentMode,cashPaymentType:data.ejaCashPaymentType,cardInstallments:data.ejaCardInstallments,pricingRevision:data.ejaPricingRevision},cfg,now);}
export {initialize};
export async function finishAttempt(db,sid,patch={},now=new Date(),force=false){
 const ar=db.collection('se7EjaAttempts').doc(sid),cr=db.collection('se7EjaContracts').doc(sid);let result;
 await db.runTransaction(async tx=>{const [a,c,s]=await Promise.all([tx.get(ar),tx.get(cr),tx.get(db.collection('students').doc(sid))]);if(!a.exists)fail(409,'A prova ainda não foi iniciada.');const inboxes=await readInbox(tx,db,s.data()?.poloId);const attempt=a.data();if(attempt.state==='finished'){result=publicAttempt(attempt);return;}if(now<new Date(attempt.startAt))fail(409,'A prova ainda não está disponível.');
 const contract=c.data(),secondDue=contract?.secondCents&&!contract.secondTriggeredAt;
 const billingBlocked=secondDue&&transitionBillingMessage((await tx.get(transitionRef(db,sid))).data());
 const expired=now>=new Date(attempt.deadlineAt),answers=expired?attempt.answers:{...attempt.answers,...validAnswers(patch,attempt.questions)};if(force&&!expired)fail(409,'O prazo ainda não terminou.');
 const finishedAt=expired?new Date(attempt.deadlineAt).toISOString():now.toISOString(),graded=score(attempt.questions,answers),final={...attempt,answers,state:'finished',finishedAt,finishReason:expired?'timeout':'submitted',...graded};result=publicAttempt(final);
 tx.set(ar,final);tx.delete(db.collection('se7EjaOpenAttempts').doc(sid));tx.set(db.collection('students').doc(sid),{ejaResult:{grade:graded.grade,approved:graded.approved,correct:graded.correct,total:graded.total,disciplinas:graded.disciplinas,zeradas:graded.zeradas,finishedAt},controleEJA:{provaAtiva:false}},{merge:true});
 if(secondDue&&!billingBlocked)await queueSecond(tx,db,sid,contract,finishedAt);
 const at=now.toISOString();writeInbox(tx,inboxes,{type:'exam_finished',studentId:sid,studentName:s.data()?.fullname||'',poloId:s.data()?.poloId||'',message:'Prova EJA concluída: '+(graded.approved?'aprovado':'reprovado')+' • nota '+graded.grade,at});tx.set(db.collection('se7EjaNotifications').doc('exam_finished_'+sid),{id:'exam_finished_'+sid,type:'exam_finished',studentId:sid,studentName:s.data()?.fullname||'',poloId:s.data()?.poloId||'',message:'Prova EJA concluída: '+(graded.approved?'aprovado':'reprovado')+' • nota '+graded.grade,at});
 });return result;
}
async function status(db,sid,student,now=new Date()){
 const [c,a,one,two,meta]=await Promise.all([db.collection('se7EjaContracts').doc(sid).get(),db.collection('se7EjaAttempts').doc(sid).get(),db.collection('se7EjaBillingJobs').doc('eja_'+sid+'_1').get(),db.collection('se7EjaBillingJobs').doc('eja_'+sid+'_2').get(),db.collection('se7EjaReschedules').doc(sid).get()]);let attempt=a.data()||null;if(attempt?.state==='in_progress'&&now>=new Date(attempt.deadlineAt))attempt=await finishAttempt(db,sid,{},now,true);
 const rulesSnap=await db.collection('config').doc('ejaSettings').get();const instrucoesProva=String(rulesSnap.data()?.instrucoesProva||'').slice(0,6000);const scheduling=scheduleView(student.partnerId?null:c.data(),student,meta.data(),attempt,now);let reschedulePaymentUrl='';if(scheduling.fee&&student.partnerId)reschedulePaymentUrl=await partnerReschedulePaymentUrl(db,student.partnerId,sid,scheduling.fee.term);else if(scheduling.fee){const invoice=await db.collection('financeLogs').doc('eja_'+sid+'_'+scheduling.fee.term).get();try{const url=new URL(invoice.data()?.invoiceUrl);if(url.protocol==='https:'&&(url.hostname==='asaas.com'||url.hostname.endsWith('.asaas.com')))reschedulePaymentUrl=url.href;}catch{}}
 if(student.partnerId||!c.exists){const course=student.courseId?await db.collection('courses').doc(student.courseId).get():null;if(!isSingleExam(course?.data()))return {isEja:false};return {scheduling,reschedulePaymentUrl,instrucoesProva,isEja:true,legacy:true,materialAllowed:student.partnerId?student.partnerFinance?.paymentState==='confirmed':student.controleEJA?.apostilaAtiva!==false,exam:scheduling.exam||student.controleEJA||{},attempt:publicAttempt(attempt),serverNow:now.toISOString()};}
 const [firstInvoice,secondInvoice]=await Promise.all([db.collection('financeLogs').doc('eja_'+sid+'_1').get(),db.collection('financeLogs').doc('eja_'+sid+'_2').get()]);const paymentURL=s=>{try{const u=new URL(s.data()?.invoiceUrl);return u.protocol==='https:'&&(u.hostname==='asaas.com'||u.hostname.endsWith('.asaas.com'))?u.href:'';}catch{return '';}};const contract=c.data(),paid=contract.paymentState==='confirmed',exam=contract.exam||null;
 return {scheduling,reschedulePaymentUrl,instrucoesProva,isEja:true,legacy:false,paymentUrl:paymentURL(firstInvoice),secondPaymentUrl:paymentURL(secondInvoice),contract:{paymentMode:contract.paymentMode,totalCents:contract.totalCents,firstCents:contract.firstCents,secondCents:contract.secondCents,cardInstallments:contract.cardInstallments,enrollmentDate:contract.enrollmentDate,firstDueDate:contract.firstDueDate,secondDueDate:contract.secondDueDate||null,earliestExamDate:contract.earliestExamDate,paymentState:contract.paymentState,firstPaymentConfirmedAt:contract.firstPaymentConfirmedAt},materialAllowed:paid,schedulingAllowed:paid&&(!attempt||scheduling.waiverPending),exam,attempt:publicAttempt(attempt),jobs:{first:one.exists?{state:one.data().state,message:one.data().message||''}:null,second:two.exists?{state:two.data().state,message:two.data().message||''}:null},serverNow:now.toISOString()};
}
export async function dispatch(db,b,u){const action=b.action;
 if(action==='eja-settings-get'){if(!['master','secretaria','financeiro'].includes(u.role))fail(403,'Acesso restrito.');const cfg=await billingSettings(db);return {settings:cfg,offer:{...cfg,...currentOffer(cfg)},today:localDate()};}
 if(action==='eja-settings-save'){
 if(u.role!=='master')fail(403,'Somente o Master altera as condições da EJA.');if(!b.settings||typeof b.settings!=='object'||Array.isArray(b.settings))fail(400,'Informe as condições financeiras.');const ref=db.collection('config').doc('ejaBilling');await db.runTransaction(async tx=>{const old=await tx.get(ref);const cfg=settings({cashPromotion:old.data()?.cashPromotion,...b.settings});if((old.data()?.revision||0)!==cfg.revision)fail(409,'As condições mudaram. Atualize antes de salvar.');tx.set(ref,{...cfg,revision:cfg.revision+1,updatedAt:new Date().toISOString(),updatedBy:u.uid});tx.set(db.collection('systemLogs').doc(),{createdAt:new Date().toISOString(),usuario:u.name||u.email||u.uid,actorUid:u.uid,modulo:'EJA',acao:'Atualizou condições financeiras da EJA',before:old.data()||defaultSettings(),after:cfg});});return {settings:await billingSettings(db)};
 }
 if(action==='eja-notifications'){
 if(!['master','secretaria','financeiro'].includes(u.role))fail(403,'Acesso restrito.');const box=await db.collection('se7EjaInbox').doc(u.role==='secretaria'?'polo_'+u.profile.poloId:'global').get();return {notifications:Object.values(box.data()?.entries||{}).sort((a,b)=>b.at.localeCompare(a.at)).slice(0,30)};
 }
 if(action==='eja-jobs'){
 if(!['master','financeiro'].includes(u.role))fail(403,'Acesso restrito.');const r=await db.collection('se7EjaBillingJobs').where('state','in',['pending','review']).limit(30).get();return {jobs:r.docs.map(d=>({id:d.id,...d.data()}))};
 }

 if(action==='eja-monitor'){
  if(!['master','secretaria'].includes(u.role))fail(403,'Acesso restrito.');
  const ids=[...new Set((Array.isArray(b.studentIds)?b.studentIds:[]).filter(id=>typeof id==='string'&&/^[-A-Za-z0-9_:]{1,128}$/.test(id)))].slice(0,30);
  if(!ids.length)return {students:[]};
  const students=await db.getAll(...ids.map(id=>db.collection('students').doc(id)));
  const allowed=[];for(const d of students){if(!d.exists)continue;try{assertStudent(u,d.data());}catch{continue;}const s=d.data();allowed.push({id:d.id,name:String(s.fullname||''),code:String(s.code||''),poloId:s.poloId||'',turmaId:s.classId||s.turmaId||''});}
  if(!allowed.length)return {students:[]};
  const attempts=await db.getAll(...allowed.map(s=>db.collection('se7EjaAttempts').doc(s.id)));
  return {students:allowed.map((s,i)=>{const a=attempts[i].data();if(!a)return {...s,state:'not_started',subjects:[],completed:0,total:0};const groups=new Map();(a.questions||[]).forEach((q,j)=>{const id=String(q.disciplinaId||'legado');if(!groups.has(id))groups.set(id,{id,name:String(q.disciplinaNome||'Prova EJA'),answered:0,total:0});const g=groups.get(id);g.total++;if(Number.isInteger(a.answers?.[String(j)]))g.answered++;});const subjects=[...groups.values()].map(g=>({...g,state:a.state==='finished'||(a.enviadas||[]).includes(g.id)?'finished':g.answered?'in_progress':'not_started'}));return {...s,state:a.state==='finished'?'finished':'in_progress',total:subjects.length,completed:subjects.filter(g=>g.state==='finished').length,subjects,savedAt:a.savedAt||null,grade:a.state==='finished'?a.grade:null,approved:a.state==='finished'?a.approved:null};})};
 }
 const sid=sidFor(b,u),student=await authorized(db,sid,u);
 if(student.partnerId&&action==='eja-billing-process')fail(409,'Consulte sua instituição parceira para esta cobrança.');
 if(student.partnerId&&action==='eja-payment-sync')return status(db,sid,student);
 if(action==='eja-admin-legacy-control'){
  if(u.role!=='master')fail(403,'Somente o Master pode alterar controles administrativos da prova.');
  if(!['schedule','toggle'].includes(b.mode))fail(400,'Operação inválida.');
  const ref=db.collection('students').doc(sid),attemptRef=db.collection('se7EjaAttempts').doc(sid);
  await db.runTransaction(async tx=>{
   const [ss,aa]=await Promise.all([tx.get(ref),tx.get(attemptRef)]);
   if(!ss.exists)fail(404,'Aluno não encontrado.');
   if(aa.exists&&aa.data()?.state==='finished'&&aa.data()?.approved===true)fail(409,'Prova concluída e aprovada: alterações bloqueadas.');
   if(aa.exists&&aa.data()?.state==='in_progress')fail(409,'Prova em andamento: alterações bloqueadas.');
   const current=ss.data()?.controleEJA||{};
   let patch;
   if(b.mode==='toggle'){if(typeof b.active!=='boolean')fail(400,'Situação inválida.');patch={provaAtiva:b.active};}
   else{
    const start=String(b.start||''),end=String(b.end||'');
    if(!/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(start)||!/^\\d{4}-\\d{2}-\\d{2}T\\d{2}:\\d{2}$/.test(end)||end<=start)fail(400,'Período de prova inválido.');
    patch={dataInicio:start,dataFim:end};
   }
   tx.set(ref,{controleEJA:{...current,...patch}},{merge:true});
  });
  return {ok:true};
 }
 if(action==='eja-status')return status(db,sid,student);
 if(action==='eja-billing-process'){if(u.role==='aluno'&&b.term===2){const a=await db.collection('se7EjaAttempts').doc(sid).get();if(a.data()?.state!=='finished')fail(403,'Conclua a prova antes da segunda cobrança.');}return processJob(db,sid,Number(b.term||1));}
 if(action==='eja-payment-sync'){const links=await db.collection('se7EjaPaymentLinks').where('studentId','==',sid).where('term','==',1).limit(2).get();for(const l of links.docs)if(l.data().position===1)await syncPayment(db,l.id);return status(db,sid,student);}
 if(action==='eja-material'){const state=await status(db,sid,student);if(!state.isEja||!state.materialAllowed)fail(403,'A apostila será liberada após a confirmação do primeiro pagamento.');const config=await db.collection('config').doc('ejaSettings').get();const url=String(config.data()?.apostilaUrl||'');let parsed;try{parsed=new URL(url);}catch{fail(409,'A apostila ainda não foi disponibilizada.');}if(parsed.protocol!=='https:')fail(409,'A apostila precisa de um endereço HTTPS válido.');return {url:parsed.href};}
 if(['eja-schedule','eja-schedule-propose','eja-reschedule-request','eja-admin-rebook'].includes(action)){const course=await db.collection('courses').doc(student.courseId).get();if(!isSingleExam(course.data()))fail(403,'Agendamento exclusivo da prova única.');const result=await schedulingAction(db,b,u,sid);if(action==='eja-reschedule-request'||action==='eja-admin-rebook')return result;return {...await status(db,sid,await authorized(db,sid,u)),...result};}
 if(action==='eja-reschedule-process'||action==='eja-reschedule-sync'){const state=await status(db,sid,student),term=state.scheduling?.fee?.term;if(!term)fail(409,'Solicite a taxa de reagendamento primeiro.');if(student.partnerId){
  const charge=await partnerStudentCharge(db,u,term,action==='eja-reschedule-process');
  return action==='eja-reschedule-process'?{state:'issued',charge}:status(db,sid,await authorized(db,sid,u));
 }if(action==='eja-reschedule-process')return processJob(db,sid,term);const links=await db.collection('se7EjaPaymentLinks').where('studentId','==',sid).where('term','==',term).limit(1).get();for(const l of links.docs)await syncPayment(db,l.id);return status(db,sid,student);}
 if(action==='eja-exam-start'){
 if(u.role!=='aluno')fail(403,'Somente o aluno inicia sua prova.');let result;const ref=db.collection('se7EjaAttempts').doc(sid),now=new Date();
 await db.runTransaction(async tx=>{const [a,c,config,rs,fresh]=await Promise.all([tx.get(ref),tx.get(db.collection('se7EjaContracts').doc(sid)),tx.get(db.collection('config').doc('ejaSettings')),tx.get(db.collection('se7EjaReschedules').doc(sid)),tx.get(db.collection('students').doc(sid))]);if(!fresh.exists||fresh.data().partnerId&&fresh.data().partnerFinance?.paymentState!=='confirmed')fail(403,'Aguarde a confirmação do primeiro pagamento.');if(rs.data()?.adminWaiver?.pending===true)fail(409,'Agende a nova prova antes de iniciar a avaliação.');if(a.exists){const existing=a.data();if(existing.state==='in_progress'&&now<new Date(existing.deadlineAt)){
  // Uma disciplina criada após o início não pode desaparecer da tentativa.
  // Acrescentar somente disciplinas inéditas no fim mantém os índices, o gabarito
  // embaralhado, os envios concluídos e as respostas já salvas intactos.
  const configured=questionsFor(config.data());
  const present=new Set((existing.questions||[]).map(q=>String(q.disciplinaId||'legado')));
  const additions=configured.filter(q=>!present.has(String(q.disciplinaId||'legado')));
  if(additions.length){
   const extra=randomizedQuestions(additions);
   const updated={...existing,questions:[...(existing.questions||[]),...extra]};
   tx.update(ref,{questions:updated.questions});
   result=publicAttempt(updated);
  }else result=publicAttempt(existing);
  return;
 }fail(409,'Esta tentativa foi encerrada. Consulte seu resultado.');}if(!['Ativo','Ativa'].includes(student.status))fail(403,'Matrícula indisponível.');let exam;
 if(c.exists){if(c.data().paymentState!=='confirmed')fail(403,'Aguarde a confirmação do primeiro pagamento.');exam=c.data().exam;}else{const course=await tx.get(db.collection('courses').doc(student.courseId));if(!isSingleExam(course.data()))fail(403,'Prova não liberada.');const start=student.controleEJA?.dataInicio,end=student.controleEJA?.dataFim;if(!start||!end)fail(409,'Solicite o agendamento à secretaria.');const parse=v=>/[Zz]|[+-]\d\d:\d\d$/.test(v)?v:v+'-03:00';exam={startAt:parse(start),cutoffAt:parse(end),deadlineAt:new Date(new Date(parse(end)).getTime()+20*60000).toISOString()};}
 if(Object.values(rs.data()?.fees||{}).some(f=>f.consumedAt&&f.newDate===(exam?.date||exam?.startAt?.slice(0,10))&&f.state!=='confirmed'))fail(403,'O pagamento da taxa de reagendamento precisa estar confirmado.');if(!exam||now<new Date(exam.startAt)||now>=new Date(exam.cutoffAt))fail(403,'A prova só pode ser iniciada na data agendada, das 08h até antes das 20h.');const questions=randomizedQuestions(questionsFor(config.data())),attempt={studentId:sid,state:'in_progress',questions,answers:{},enviadas:[],sequence:0,startAt:exam.startAt,cutoffAt:exam.cutoffAt,deadlineAt:exam.deadlineAt,startedAt:now.toISOString(),instructions:String(config.data().instrucoesProva||'Leia as questões e marque uma alternativa.').slice(0,6000)};tx.create(ref,attempt);tx.create(db.collection('se7EjaOpenAttempts').doc(sid),{studentId:sid,deadlineAt:new Date(exam.deadlineAt).toISOString()});result=publicAttempt(attempt);
 });return {attempt:result,serverNow:now.toISOString()};
 }
 if(action==='eja-exam-save'){
 if(u.role!=='aluno')fail(403,'Somente o aluno registra respostas.');let result;await db.runTransaction(async tx=>{const r=db.collection('se7EjaAttempts').doc(sid),a=await tx.get(r);if(!a.exists||a.data().state!=='in_progress'||Date.now()>=new Date(a.data().deadlineAt).getTime())fail(409,'O prazo da prova terminou.');if(!Number.isInteger(b.sequence)||b.sequence<1)fail(400,'Sequência inválida.');const old=a.data();if(b.sequence<=old.sequence){result={saved:true,sequence:old.sequence};return;}const patch=validAnswers(b.answers,old.questions);if(Object.keys(patch).some(k=>(old.enviadas||[]).includes(old.questions[Number(k)].disciplinaId||'legado')))fail(409,'Disciplina já enviada.');const answers={...old.answers,...patch};tx.update(r,{answers,sequence:b.sequence,savedAt:new Date().toISOString()});result={saved:true,sequence:b.sequence};});return result;
 }
 if(action==='eja-exam-submit-subject'){
 if(u.role!=='aluno')fail(403,'Somente o aluno pode enviar sua disciplina.');
 const now=new Date(),ref=db.collection('se7EjaAttempts').doc(sid);let complete=false,groupsDone=[];
 await db.runTransaction(async tx=>{
 const snap=await tx.get(ref);if(!snap.exists||snap.data().state!=='in_progress'||now>=new Date(snap.data().deadlineAt))fail(409,'Prazo da avaliação encerrado.');
 const old=snap.data(),key=String(b.disciplinaId||''),groups=[...new Set(old.questions.map(q=>q.disciplinaId||'legado'))],sent=old.enviadas||[];
 if(!groups.includes(key)||sent.includes(key))fail(409,'Disciplina inválida ou já enviada.');
 const indices=old.questions.flatMap((q,i)=>(q.disciplinaId||'legado')===key?[i]:[]);
 const patch=validAnswers(b.answers||{},old.questions);
 if(Object.keys(patch).some(x=>!indices.includes(Number(x))))fail(400,'Envie somente respostas desta disciplina.');
 const answers={...old.answers,...patch};if(indices.some(i=>!Number.isInteger(answers[String(i)])))fail(409,'Responda todas as questões antes de enviar.');
 groupsDone=[...sent,key];complete=groupsDone.length===groups.length;
 tx.update(ref,{answers,enviadas:groupsDone,sequence:(old.sequence||0)+1,savedAt:now.toISOString()});
 });
 if(complete)return {complete:true,attempt:await finishAttempt(db,sid,{})};
 return {complete:false,enviadas:groupsDone};
 }
 if(action==='eja-exam-finish'){if(u.role!=='aluno')fail(403,'Somente o aluno finaliza sua prova.');const snap=await db.collection('se7EjaAttempts').doc(sid).get();if(snap.exists&&Date.now()<new Date(snap.data().deadlineAt).getTime()&&(snap.data().enviadas||[]).length<[...new Set((snap.data().questions||[]).map(q=>q.disciplinaId||'legado'))].length)fail(409,'Conclua todas as disciplinas antes de finalizar.');const result=await finishAttempt(db,sid,b.answers||{});return {attempt:result};}
 fail(404,'Operação EJA não encontrada.');
}
export async function tick(db){let closed=0,processed=0;const attempts=await db.collection('se7EjaOpenAttempts').where('deadlineAt','<=',new Date().toISOString()).limit(100).get();for(const a of attempts.docs)if(Date.now()>=new Date(a.data().deadlineAt).getTime()){await finishAttempt(db,a.id,{},new Date(),true);closed++;}const jobs=await db.collection('se7EjaBillingJobs').where('state','==','pending').limit(5).get();for(const j of jobs.docs){if(processed>=3)break;await processJob(db,j.data().studentId,j.data().term);processed++;}return {closed,processed};}
