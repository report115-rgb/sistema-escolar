import {assertTransitionBilling} from './eja-financial-transition.mjs';
import {reservePartnerReschedule} from './eja-partner-asaas.mjs';
import {readInbox,writeInbox} from './eja-inbox.mjs';
import {addDays,localDate,windowFor} from './eja-policy.mjs';
const fail=(status,m)=>{throw Object.assign(Error(m),{status});};
export const feeTerm=t=>typeof t==='string'&&/^r[1-9]\d{0,3}$/.test(t);
export function scheduleView(c,s,m={},attempt=null,now=new Date()){
 let exam=c?.exam||m.exam||null;if(!exam&&s.controleEJA?.dataInicio){const date=s.controleEJA.dataInicio.slice(0,10);try{exam={date,...windowFor(date)};}catch{}}
 const missed=!!exam&&!attempt&&now>=new Date(exam.cutoffAt),key=exam?.date||'',entry=Object.entries(m.fees||{}).find(([,f])=>f.examKey===key&&!f.consumedAt),fee=entry?{term:entry[0],...entry[1]}:null;
 const waiverPending=m.adminWaiver?.pending===true;
 const earliest=c?.earliestExamDate||(s.enrollmentDate?addDays(s.enrollmentDate,30):null);
 const today=localDate(now),tomorrow=addDays(today,1);
 const nextAvailable=missed||now>=new Date(windowFor(today).cutoffAt)?tomorrow:today;
 const minDate=missed||waiverPending?(earliest&&earliest>nextAvailable?earliest:nextAvailable):earliest;
 return {exam,missed,waiverPending,fee:fee?{term:fee.term,state:fee.state,amountCents:fee.amountCents,dueDate:fee.dueDate}:null,minDate,feeCents:3000,hasRescheduleBilling:Object.keys(m.fees||{}).length>0,proposal:m.proposal?.forExamKey===key?m.proposal:null};
}
export function feeContract(meta,term,student){const f=meta?.fees?.[term];if(!feeTerm(term)||!f)fail(404,'Taxa não solicitada.');return {paymentMode:'boleto',studentName:student.fullname,firstCents:f.amountCents,secondCents:f.amountCents,firstDueDate:f.dueDate,secondDueDate:f.dueDate,cardInstallments:0};}
export async function schedulingAction(db,b,u,sid){const cr=db.collection('se7EjaContracts').doc(sid),mr=db.collection('se7EjaReschedules').doc(sid),ar=db.collection('se7EjaAttempts').doc(sid),sr=db.collection('students').doc(sid);let result;const now=new Date();
 await db.runTransaction(async tx=>{
 const [cs,ms,a,ss]=await Promise.all([tx.get(cr),tx.get(mr),tx.get(ar),tx.get(sr)]);
 if(!ss.exists)fail(404,'Aluno não encontrado.');
 const c=cs.data(),m=ms.data()||{},s=ss.data(),previous=a.data();
 const v=scheduleView(c,s,m,previous,now);
 const authorizing=b.action==='eja-admin-rebook';
 const usingWaiver=b.action==='eja-schedule'&&v.waiverPending;
 if(!['Ativo','Ativa'].includes(s.status))fail(403,'Matrícula indisponível.');
 if(previous?.state==='finished'&&previous.approved===true)fail(409,'Prova concluída e aprovada: reagendamento bloqueado.');
 if(previous&&!(previous.state==='finished'&&(authorizing||usingWaiver)))fail(409,'Uma prova em andamento ou concluída exige liberação administrativa para uma nova tentativa.');
 if(s.partnerId&&s.partnerFinance?.paymentState!=='confirmed')fail(403,'Aguarde a confirmação do primeiro pagamento.');
 if(c&&c.paymentState!=='confirmed')fail(403,'Aguarde a confirmação do primeiro pagamento.');

 if(authorizing){
  if(u.role!=='master'||s.partnerId)fail(403,'Isenção exclusiva do Master para alunos da Matriz.');
  if(v.waiverPending){result={waived:true,duplicate:true};return;}
  if(v.exam&&(!v.missed&&!previous||v.exam.date>localDate(now)))fail(409,'O aluno já tem uma prova agendada. O agendamento atual será mantido.');
  if(v.hasRescheduleBilling)fail(409,'Já existe uma cobrança de reagendamento. Consulte o Financeiro antes de liberar a isenção.');
  const stamp=now.toISOString();
  tx.set(mr,{adminWaiver:{pending:true,date:null,previousDate:v.exam?.date||null,grantedBy:u.uid,grantedAt:stamp,amountCents:3000,reason:String(b.reason||'Nova oportunidade').slice(0,180),consumedAt:null}},{merge:true});
  tx.set(db.collection('systemLogs').doc(),{createdAt:stamp,actorUid:u.uid,usuario:u.name||u.uid,modulo:'EJA',acao:'Master autorizou novo agendamento isento de R$ 30,00',studentId:sid,previousDate:v.exam?.date||null});
  result={waived:true};return;
 }
 if(v.waiverPending&&!usingWaiver)fail(409,'A nova prova foi liberada sem taxa. Escolha a data pelo aplicativo do aluno.');
 if(b.action==='eja-reschedule-request'){
 if(u.role!=='aluno'||b.acceptFee!==true)fail(403,'O aluno deve confirmar a taxa de R$ 30,00.');if(!v.missed)fail(409,'A taxa só é necessária após perder a data sem iniciar a prova.');if(v.fee){result={term:v.fee.term};return;}if(!s.partnerId)await assertTransitionBilling(db,sid,ref=>tx.get(ref));if(s.partnerId&&process.env.SE7_PARTNER_BILLING_ENABLED!=='true')fail(503,'Emissão individual aguardando homologação.');const cycle=Math.max(0,...Object.keys(m.fees||{}).map(t=>Number(t.slice(1))||0))+1;if(cycle>9999)fail(409,'Solicite revisão do cadastro.');const term='r'+cycle,due=addDays(localDate(now),2),fee={amountCents:3000,dueDate:due,examKey:v.exam.date,state:'pending',requestedAt:now.toISOString(),...(s.partnerId?{partnerId:s.partnerId}:{})};tx.set(mr,{fees:{[term]:fee}},{merge:true});if(s.partnerId){
  reservePartnerReschedule(tx,db,s.partnerId,sid,term,fee);
  result={term};return;
 }
 const id='eja_'+sid+'_'+term;tx.create(db.collection('se7EjaBillingJobs').doc(id),{studentId:sid,term,state:'pending',phase:'customer',createdAt:now.toISOString()});tx.create(db.collection('financeLogs').doc(id),{studentId:sid,studentName:s.fullname,description:'EJA — taxa de reagendamento da prova',amount:30,date:due,status:'PENDENTE',ejaManaged:true,ejaTerm:term});result={term};return;
 }
 const exam=windowFor(b.date);if(b.date<localDate(now)||now>=new Date(exam.cutoffAt))fail(409,'Escolha uma data futura disponível.');
 if(b.action==='eja-schedule-propose'){
 if(!['master','secretaria'].includes(u.role))fail(403,'Proposta restrita à secretaria.');if(v.missed)fail(403,'Após perder a data, somente o aluno pode pagar e reagendar pelo aplicativo.');if(!v.exam)fail(409,'O primeiro agendamento deve ser feito pelo aluno no aplicativo.');tx.set(mr,{proposal:{date:b.date,forExamKey:v.exam.date,by:u.uid,at:now.toISOString()}},{merge:true});result={proposed:true};return;
 }
 if(u.role!=='aluno')fail(403,'Somente o aluno confirma e salva o agendamento.');if(!usingWaiver&&v.exam&&!v.missed&&b.date!==v.exam.date&&b.date!==v.proposal?.date)fail(403,'Solicite a alteração da data à secretaria e confirme a proposta no aplicativo.');if(!v.minDate)fail(409,'Solicite à secretaria o registro da data de matrícula.');if(b.date<v.minDate)fail(409,'Sua prova poderá ser realizada a partir de '+v.minDate.split('-').reverse().join('/')+'.');if(!usingWaiver&&v.missed&&v.fee?.state!=='confirmed')fail(403,'Confirme o pagamento da taxa de R$ 30,00 para reagendar.');
 const inboxes=await readInbox(tx,db,s.poloId),stamp=now.toISOString();
 const patch={exam:{date:b.date,...exam},proposal:null};
 if(usingWaiver){
  patch.adminWaiver={...m.adminWaiver,pending:false,date:b.date,consumedAt:stamp};
  if(previous){
   const archiveId=sid+'_'+String(previous.startedAt||previous.finishedAt||stamp).replace(/[^0-9]/g,'');
   tx.create(db.collection('se7EjaAttemptHistory').doc(archiveId),{...previous,studentId:sid,archivedAt:stamp,archivedBy:m.adminWaiver.grantedBy,archiveReason:m.adminWaiver.reason});
   tx.delete(ar);
  }
 }else if(v.missed){
  patch.fees={[v.fee.term]:{...m.fees[v.fee.term],consumedAt:stamp,newDate:b.date}};
 }
 tx.set(mr,patch,{merge:true});
 writeInbox(tx,inboxes,{type:'exam_scheduled',studentId:sid,studentName:s.fullname,poloId:s.poloId||'',at:stamp,message:'Aluno confirmou agendamento da prova EJA para '+b.date+' • 08h às 20h.'});
 if(cs.exists)tx.update(cr,{exam:patch.exam,scheduledAt:stamp,scheduledBy:u.uid});
 tx.set(sr,{controleEJA:{dataInicio:exam.startAt,dataFim:exam.cutoffAt,provaAtiva:!cs.exists}},{merge:true});
 tx.set(db.collection('systemLogs').doc(),{createdAt:stamp,actorUid:u.uid,usuario:s.fullname,modulo:'EJA',acao:'Aluno confirmou agendamento da prova para '+b.date});
 result={scheduled:true};
 });return result;
}
