import {attendanceRule} from '../assets/se7-attendance-rules.js';
import {planEntry} from '../assets/se7-ingress-policy.js';
import {calendarSemester,assessmentEvents,assessmentDate,semesterSubjects,subjectTeachers,simulationReadiness,examPrintWindow} from '../assets/se7-exam-calendar.js';
import {assertExam,assertStudent,poloIds,requirePolo} from './polos.mjs';
import {randomBytes,randomInt,createHash} from 'node:crypto';
import {validId,password} from './security.mjs';
import {FieldValue as F} from './admin.mjs';
import {gradeEmail} from './email.mjs';
import {annulledQuestions,score} from './exam-annulments.mjs';
export {score};
const fail=(s,m)=>{throw Object.assign(new Error(m),{status:s});},hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex'),stamp=()=>new Date().toISOString();
const txt=(x,n=200)=>{if(typeof x!=='string'||!x.trim()||x.length>n)fail(400,'Preencha os textos da avaliação.');return x.trim();};
const staff=u=>{if(!['master','professor','secretaria'].includes(u.role))fail(403,'Acesso restrito às avaliações.');};
const admin=u=>{if(u.role!=='master')fail(403,'Acesso restrito ao master.');};
const scanner=u=>{if(!['master','secretaria','professor'].includes(u.role))fail(403,'Correção restrita a Master, Secretaria e professores.');};
const iso=x=>{if(!/^\d{4}-\d{2}-\d{2}$/.test(x||'')||!Number.isFinite(Date.parse(x+'T12:00:00Z'))||new Date(x+'T12:00:00Z').toISOString().slice(0,10)!==x)fail(400,'Data inválida.');return x;};
export function schedule(date,exam={}){
 iso(date);
 const nextMonday=new Date(date+'T12:00:00Z');
 const year=nextMonday.getUTCFullYear();
 nextMonday.setUTCDate(nextMonday.getUTCDate()+((8-nextMonday.getUTCDay())%7||7));
 const {start,end}=examPrintWindow({...exam,eventDate:date});
 return {printStart:start,printEnd:end,keyStart:Date.parse(nextMonday.toISOString().slice(0,10)+'T08:00:00-03:00'),keyEnd:Date.parse((year+1)+'-01-01T00:00:00-03:00')};
}
export function printAllowed(exam,u,now=Date.now()){if(exam.state!=='final')fail(409,'Finalize a avaliação antes de imprimir.');const s=schedule(exam.eventDate,exam);if(!['master','secretaria'].includes(u.role))fail(403,'Impressão restrita à secretaria e ao master.');const fmt=ms=>new Date(ms).toLocaleString('pt-BR',{timeZone:'America/Belem',dateStyle:'short',timeStyle:'short'});if(now<s.printStart)fail(403,'Impressão não autorizada. Esta avaliação somente poderá ser impressa a partir de '+fmt(s.printStart)+' até '+fmt(s.printEnd)+'.');if(now>=s.printEnd)fail(403,'Impressão não autorizada. O período autorizado foi de '+fmt(s.printStart)+' até '+fmt(s.printEnd)+'. Prazo encerrado. Solicite autorização da Direção.');return true;}
async function doc(db,c,id){const d=await db.collection(c).doc(validId(id)).get();if(!d.exists)fail(404,'Registro não encontrado.');return {id:d.id,...d.data()};}
async function teacher(db,u,id){const tid=u.role==='professor'?u.profile?.teacherId:id;if(!tid)fail(403,'Sua conta ainda precisa ser vinculada ao cadastro de colaborador pelo master.');const t=await doc(db,'teachers',tid);if(u.role==='professor'&&t.authUid!==u.uid)fail(403,'Vínculo de professor inválido.');return t;}
async function readExam(db,id,u){staff(u);const e=await doc(db,'se7Exams',id);assertExam(u,e);if(u.role==='professor'){const t=await teacher(db,u);if(e.teacherId!==t.id)fail(403,'Avaliação de outro professor.');}return e;}
function publicExam(e,u){const x={...e};return x;}
export async function bind(db,auth,b,u){admin(u);const ids=[...new Set((b.poloIds||[]).map(validId))];if(!ids.length||ids.length>30)fail(400,'Selecione os polos em que o professor atua.');for(const id of ids)await requirePolo(db,id);const t=await doc(db,'teachers',b.teacherId),course=await doc(db,'courses',b.courseId);let user;if(b.uid){user=await auth.getUser(validId(b.uid));if(user.uid===process.env.SE7_MASTER_UID||user.customClaims?.studentId||user.uid.startsWith('se7s_'))fail(403,'Conta não pode ser vinculada como professor.');}else{password(b.password);if(!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email||''))fail(400,'Informe um e-mail válido.');try{user=await auth.getUserByEmail(b.email.trim().toLowerCase());fail(409,'E-mail já existe. Informe o UID dessa conta.');}catch(e){if(e.code!=='auth/user-not-found')throw e;}user=await auth.createUser({email:b.email.trim().toLowerCase(),password:b.password,displayName:t.fullname});}
 const ref=db.collection('se7Staff').doc(user.uid),tr=db.collection('teachers').doc(t.id);try{await db.runTransaction(async tx=>{const [ts,ss]=await Promise.all([tx.get(tr),tx.get(ref)]);if(ts.data().authUid&&ts.data().authUid!==user.uid)fail(409,'Colaborador já vinculado a outra conta.');if(ss.exists&&(ss.data().perfil!=='professor'||ss.data().teacherId&&ss.data().teacherId!==t.id))fail(409,'Conta já vinculada a outro perfil ou colaborador.');tx.set(ref,{nome:t.fullname,email:user.email||'',perfil:'professor',disabled:false,teacherId:t.id,poloIds:ids,poloId:ids[0]},{merge:true});tx.update(tr,{authUid:user.uid,courseId:course.id,poloIds:ids});});await auth.setCustomUserClaims(user.uid,{...user.customClaims,role:'professor'});return {ok:true,uid:user.uid};}catch(e){if(!b.uid)await auth.deleteUser(user.uid).catch(()=>{});throw e;}}
export async function catalog(db,u){staff(u);const t=u.role==='professor'?await teacher(db,u):null;const campusQuery=name=>{const q=db.collection(name),ids=poloIds(u);return u.role==='professor'?q.where('poloId','in',ids.length?ids:['__unassigned_denied__']):q;};const courseData=t?db.collection('courses').doc(t.courseId).get().then(d=>({docs:d.exists?[d]:[]})):db.collection('courses').get();const [cs,gs,ts,es,cal]=await Promise.all([courseData,campusQuery('classes').get(),['master','secretaria'].includes(u.role)?db.collection('teachers').get():null,u.role==='professor'?db.collection('se7Exams').where('teacherId','==',t.id).get():u.role==='secretaria'?db.collection('se7Exams').where('poloId','in',poloIds(u).length?poloIds(u):['__unassigned_denied__']).get():db.collection('se7Exams').get(),campusQuery('academicCalendars').get()]);const [ps,staffSnap]=await Promise.all([db.collection('polos').get(),db.collection('se7Staff').get()]);const editorNames=new Map();for(const d of staffSnap.docs){const v=d.data();const name=String(v.nome||v.fullname||v.name||'').trim();if(name)for(const id of [d.id,v.uid,v.authUid,v.userId].filter(Boolean))editorNames.set(String(id),name);}for(const d of ts?.docs||[]){const v=d.data();const name=String(v.fullname||v.nome||'').trim();if(name)for(const id of [v.authUid,v.uid].filter(Boolean))editorNames.set(String(id),name);}if(u.uid&&!editorNames.has(String(u.uid))&&u.role==='master')editorNames.set(String(u.uid),String(u.profile?.nome||u.profile?.fullname||'Master'));const nonTeachers=new Set(staffSnap.docs.filter(d=>['secretaria','financeiro','totem','preceptor'].includes(String(d.data().perfil||'').toLowerCase())).flatMap(d=>[d.id,d.data().teacherId,d.data().nome,d.data().fullname].filter(Boolean).map(v=>String(v).trim().toLowerCase())));return {polos:ps.docs.filter(d=>u.role==='master'||poloIds(u).includes(d.id)).map(d=>({id:d.id,...d.data()})),role:u.role,teacher:t?{...t,poloIds:poloIds(u)}:null,courses:cs.docs.filter(d=>!t||d.id===t.courseId).map(d=>({id:d.id,...d.data()})),classes:gs.docs.filter(d=>(!t||d.data().courseId===t.courseId)&&(u.role==='master'||poloIds(u).includes(d.data().poloId))).map(d=>({id:d.id,...d.data()})),teachers:ts?.docs.filter(d=>!d.data().deletedAt&&!d.data().mergedInto&&!nonTeachers.has(String(d.id).toLowerCase())&&!nonTeachers.has(String(d.data().authUid||'').toLowerCase())&&!nonTeachers.has(String(d.data().fullname||'').trim().toLowerCase())).map(d=>({id:d.id,...d.data()}))||[],exams:await Promise.all(es.docs.filter(d=>(u.role==='master'||poloIds(u).includes(d.data().poloId))).map(async d=>{const exam={id:d.id,...d.data()};const closedAt=await refreshExamClosure(db,exam);return {...publicExam(exam,u),...(closedAt?{closedAt}:{}),lastEditorName:editorNames.get(String(exam.updatedBy||''))||''};})),events:cal.docs.filter(d=>(!t||d.data().courseId===t.courseId)&&(u.role==='master'||poloIds(u).includes(d.data().poloId))).map(d=>({id:d.id,...d.data()}))};}
export async function save(db,b,u){if(!['master','professor','secretaria'].includes(u.role))fail(403,'Não pode editar avaliações.');const t=await teacher(db,u,b.teacherId);const linked=u.role==='professor'?poloIds(u):Array.isArray(t.poloIds)?t.poloIds:[];if(!linked.length)fail(409,'Vincule o professor a um polo antes de criar a avaliação.');const requested=b.poloId|| (linked.length===1?linked[0]:'');if(!requested)fail(400,'Selecione o polo da avaliação entre os polos do professor.');if(!linked.includes(requested))fail(403,'Professor não vinculado a este polo.');if(u.role==='secretaria'&&!poloIds(u).includes(requested))fail(403,'Polo fora da autorização da secretaria.');const polo=await requirePolo(db,requested),g=await doc(db,'classes',b.classId);if(!t.courseId||g.courseId!==t.courseId)fail(400,'Turma não pertence ao curso do professor.');if(!g.poloId||g.poloId!==polo.id)fail(400,'Turma e avaliação precisam pertencer ao mesmo polo. Edite o cadastro da turma.');const c=await doc(db,'courses',t.courseId),kind=['single','simulation'].includes(b.kind)?b.kind:null;if(!kind)fail(400,'Tipo de avaliação inválido.');let semester=calendarSemester(b.semester);const questions=b.questions;if(!Array.isArray(questions)||questions.length>35||(b.state==='final'&&questions.length<1))fail(400,'Cadastre até 35 questões; a finalização exige pelo menos uma.');const keys=new Set(),qs=questions.map(q=>{const subject=c.subjects?.find(s=>String(s.id)===String(q.subjectId));if(!subject)fail(400,'Disciplina fora do curso.');if(!Array.isArray(q.options)||q.options.length!==5||(b.state==='final'&&(!Number.isInteger(q.correct)||q.correct<0||q.correct>4)))fail(400,'Cada questão finalizada precisa de cinco alternativas e uma resposta correta.');const id=q.id?validId(q.id):randomBytes(12).toString('hex');if(keys.has(id))fail(400,'Questão duplicada.');keys.add(id);return {id,subjectId:String(subject.id),subjectName:subject.name,text:b.state==='final'?txt(q.text,4000):String(q.text||'').slice(0,4000),options:q.options.map(a=>b.state==='final'?txt(a,1500):String(a||'').slice(0,1500)),correct:Number.isInteger(q.correct)&&q.correct>=0&&q.correct<=4?q.correct:null,fixed:q.fixed===true};});const subjectId=kind==='single'?String(b.subjectId||qs[0]?.subjectId):'';const subject=kind==='single'?c.subjects?.find(s=>String(s.id)===subjectId):null;if(kind==='single'&&(!subject||qs.some(q=>q.subjectId!==subjectId)))fail(400,'Prova única deve conter questões somente da disciplina selecionada.');
 let eventId=b.eventId||'',eventDate='',scheduled=null;
 if(eventId){scheduled=await doc(db,'academicCalendars',eventId);if(!assessmentEvents([scheduled],{classId:g.id,courseId:c.id,kind,subject}).length)fail(400,'Evento incompatível com o tipo de avaliação, disciplina ou turma.');}
 else{const all=await db.collection('academicCalendars').where('classId','==',g.id).get();const candidates=assessmentEvents(all.docs.map(d=>({id:d.id,...d.data()})),{classId:g.id,courseId:c.id,kind,subject,semester});if(candidates.length===1){scheduled=candidates[0];eventId=scheduled.id;}}
 if(scheduled){const sem=calendarSemester(scheduled.semestre||scheduled.semester);if(!sem)fail(409,'Informe o semestre deste evento no calendário acadêmico.');if(semester&&semester!==sem)fail(409,'O semestre precisa corresponder ao evento do calendário.');semester=sem;const date=assessmentDate(scheduled,String(b.eventDate||''));if(b.eventDate&&!date.dates.includes(b.eventDate))fail(400,'Data fora do evento.');eventDate=date.value;if(eventDate)iso(eventDate);}
 if(!semester)fail(400,'Selecione um semestre cadastrado no calendário.');if(b.state==='final'&&kind==='simulation'){const eventsSnapshot=await db.collection('academicCalendars').where('classId','==',g.id).get();const required=semesterSubjects(c.subjects||[],eventsSnapshot.docs.map(d=>({id:d.id,...d.data()})),{classId:g.id,courseId:c.id,semester});const missing=required.filter(sub=>!qs.some(q=>q.subjectId===String(sub.id)));if(missing.length)fail(409,'Disciplinas sem avaliação. Existem disciplinas faltando cadastrar questões: '+missing.map(x=>x.name).join(', ')+'.');}if(b.state==='final'&&(!eventId||!eventDate))fail(400,'Cadastre ou selecione o evento da avaliação e a data no calendário antes de finalizar.');
 let autoReady=false;
 if(b.state==='draft'&&kind==='simulation'&&eventId&&eventDate&&qs.length){
  const calendar=await db.collection('academicCalendars').where('classId','==',g.id).get();
  autoReady=simulationReadiness({classId:g.id,courseId:c.id,semester,eventId,eventDate,questions:qs},
   c.subjects||[],calendar.docs.map(d=>({id:d.id,...d.data()}))).ready;
 }
 if(b.autoFinalizeOnly===true&&!autoReady)fail(409,'O simulado ainda tem pendências. Atualize a lista para conferir.');
 const state=b.state==='final'||autoReady?'final':'draft';
 const ref=b.id?db.collection('se7Exams').doc(validId(b.id)):db.collection('se7Exams').doc();return db.runTransaction(async tx=>{const livePolo=await tx.get(db.collection('polos').doc(polo.id));if(!livePolo.exists||livePolo.data().active===false)fail(403,'O polo da avaliação está desabilitado.');const old=await tx.get(ref);if(old.exists){assertExam(u,old.data());if(u.role==='professor'&&old.data().teacherId!==t.id)fail(403,'Avaliação de outro professor.');if(old.data().closedAt||await allCorrectionsConfirmed(db,{...old.data(),id:ref.id},query=>tx.get(query)))fail(409,'Avaliação finalizada. A edição está bloqueada.');if(old.data().revision!==b.revision)fail(409,'Avaliação alterada. Abra novamente antes de salvar.');if(old.data().teacherId!==t.id)fail(400,'Responsável não pode ser trocado em uma avaliação existente.');}const previouslyFinalized=old.data()?.hasBeenFinalized===true||old.data()?.state==='final';const e={poloId:polo.id,poloName:polo.name,teacherId:t.id,teacherName:t.fullname,courseId:c.id,courseName:c.name,classId:g.id,className:g.name,semester,kind,subjectId,title:kind==='simulation'?'Simulado Avaliativo Final de Semestre':subject.name,questions:qs,state,hasBeenFinalized:previouslyFinalized||state==='final',eventId,eventDate,revision:(old.data()?.revision||0)+1,updatedAt:stamp(),updatedBy:u.uid,createdAt:old.data()?.createdAt||stamp()};tx.set(ref,e);return {id:ref.id,revision:e.revision,state:e.state,eventId:e.eventId,eventDate:e.eventDate,...(e.state==='final'&&!previouslyFinalized?{readyNotice:[kind==='simulation'?'Simulado pronto':'Prova pronta',e.title,e.className,e.poloName].filter(Boolean).join(' · ')}:{})};});}
const shuffled=a=>{const r=[...a];for(let i=r.length-1;i>0;i--){const j=randomInt(i+1);[r[i],r[j]]=[r[j],r[i]];}return r;};
export function variantQuestions(qs){const subjects=[...new Set(qs.map(q=>q.subjectId))],out=[];for(const sid of subjects){const group=qs.filter(q=>q.subjectId===sid),movable=shuffled(group.filter(q=>!q.fixed));for(const q of group){const v=q.fixed?q:movable.shift(),order=v.fixed?[0,1,2,3,4]:shuffled([0,1,2,3,4]);out.push({...v,options:order.map(i=>v.options[i]),correct:order.indexOf(v.correct),sourceCorrect:v.correct});}}return out;}
const examRosterQuery=(db,exam)=>db.collection('students').where('classId','==',exam.classId).where('poloId','==',exam.poloId||'__unassigned__');
export async function roster(db,b,u){
 const exam=await readExam(db,b.id,u);
 if(!['master','secretaria'].includes(u.role))fail(403,'Impressão restrita.');
 const snapshot=await examRosterQuery(db,exam).get();
 const active=snapshot.docs.filter(doc=>activeExamStudent(exam,doc.data()));
 const classify=b.includeAttendance===true&&exam.kind==='simulation'&&exam.state==='final'
  ? await attendanceClassification(db,exam) : null;
 const students=await Promise.all(active.map(async doc=>{
  const {fullname:name,status}=doc.data();
  const binding=b.includePrintStatus===true?(await printBinding(db,exam.id,doc.id).get()).data():null;
  return {id:doc.id,name,status,...(classify?classify(doc):{}),
   ...(b.includePrintStatus===true?{issued:!!binding?.versionId,reprintAllowed:binding?.reprint?.available===true}:{})};
 }));
 return {students,schedule:exam.eventDate?schedule(exam.eventDate,exam):null};
}
const printBinding=(db,examId,studentId)=>db.collection('se7ExamPrintBindings').doc(hash([examId,studentId]));
const authorizationRef=(db,examId,studentId)=>db.collection('se7ExamAttendanceAuthorizations').doc(hash([examId,studentId]));
const authorizedSubjects=(exam,authorization)=>authorization?.eventDate===exam.eventDate&&authorization.semester===exam.semester&&authorization.classId===exam.classId&&authorization.courseId===exam.courseId&&authorization.poloId===exam.poloId
 ? authorization.subjectIds : [];
const activeExamStudent=(exam,student)=>student&&student.legacyStudent!==true&&
 ['Ativo','Ativa'].includes(student.status)&&student.poloId===exam.poloId&&
 student.classId===exam.classId&&student.courseId===exam.courseId;

async function allCorrectionsConfirmed(db,exam,read){
 if(exam.kind!=='simulation'||exam.state!=='final'||/\bEJA\b/i.test(exam.courseName||''))return false;
 const examDay=Date.parse(exam.eventDate+'T00:00:00-03:00');
 if(!Number.isFinite(examDay)||examDay>Date.now())return false;

 const results=await read(db.collection('se7ExamResults').where('examId','==',exam.id));
 const confirmed=new Set();
 for(const result of results.docs){
  const {studentId,eventDate,confirmedReadAt}=result.data();
  if(eventDate===exam.eventDate&&confirmedReadAt)confirmed.add(studentId);
 }
 if(!confirmed.size)return false;

 const roster=await read(examRosterQuery(db,exam));
 const active=roster.docs.filter(student=>activeExamStudent(exam,student.data()));
 return active.length>0&&active.every(student=>confirmed.has(student.id));
}

async function closeCompletedExam(db,exam){
 if(exam.closedAt)return exam.closedAt;
 if(!await allCorrectionsConfirmed(db,exam,query=>query.get()))return null;

 const ref=db.collection('se7Exams').doc(exam.id);
 return db.runTransaction(async tx=>{
  const doc=await tx.get(ref);
  if(!doc.exists)return null;
  const current={...doc.data(),id:doc.id};
  if(current.closedAt)return current.closedAt;
  if(!await allCorrectionsConfirmed(db,current,query=>tx.get(query)))return null;
  const closedAt=stamp();
  tx.update(ref,{closedAt});
  return closedAt;
 });
}

async function refreshExamClosure(db,exam){
 try{
  return await closeCompletedExam(db,exam);
 }catch(error){
  console.warn('Falha ao atualizar a finalização do simulado',exam.id,error.message);
  return null;
 }
}

export function nominalQuestions(exam,student,calendars,authorization){
 const nominal=examComposition(exam,student,calendars,authorization);
 if(!nominal.questions.length)fail(409,'Este aluno não possui disciplinas elegíveis neste simulado. Confira o ingresso e o calendário.');
 return nominal;
}

function examComposition(exam,student,calendars,authorization){
 if(student.legacyStudent===true)fail(409,'Cadastro de aluno antigo sem participação nas avaliações desta turma.');
 if(exam.kind!=='simulation'){const failed=exam.questions.some(q=>attendanceRule(student,q.subjectName,calendars,{semester:exam.semester}).failed);if(failed)fail(409,'Aluno reprovado por falta nesta disciplina. Avaliação não liberada.');return {questions:exam.questions,eligibility:null};}
 const date=student.enrollmentDate;if(!/^\d{4}-\d{2}-\d{2}$/.test(date||'')||!Number.isFinite(Date.parse(date+'T12:00:00Z'))||new Date(date+'T12:00:00Z').toISOString().slice(0,10)!==date)fail(409,'Confira a data de matrícula do aluno antes de imprimir o simulado.');
 const normalize=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 const scoped=calendars.filter(c=>c.classId===exam.classId&&(!c.courseId||c.courseId===exam.courseId)&&(!c.poloId||c.poloId===exam.poloId)).map(c=>({...c,semestre:calendarSemester(c.semestre||c.semester),dates:(c.dates||[]).filter(d=>d<=exam.eventDate)}));
 const plan=planEntry({courseId:exam.courseId,classId:exam.classId,enrollmentDate:date,calendars:scoped});
 const subjectIds=[...new Set(exam.questions.map(q=>q.subjectId))],included=[],excluded=[],authorized=authorizedSubjects(exam,authorization);
 for(const id of subjectIds){const name=exam.questions.find(q=>q.subjectId===id).subjectName;const matches=g=>normalize(g.subject)===normalize(name)&&calendarSemester(g.semester)===calendarSemester(exam.semester);
  const yes=plan.planned.filter(matches),no=plan.notTaken.filter(matches);if(!yes.length&&!no.length)fail(409,'Confira o calendário da disciplina '+name+' no semestre da avaliação antes de imprimir.');
  const frequency=attendanceRule(student,name,scoped,{semester:exam.semester});if(!yes.length){excluded.push({id,name,reason:no[0].reason});continue;}
  if(frequency.failed&&!authorized.includes(id)){excluded.push({id,name,reason:'Reprovado por falta',frequency});continue;}
  included.push({id,name,entryDate:yes[0].entryDate});
 }
 const ids=new Set(included.map(s=>s.id)),questions=exam.questions.filter(q=>ids.has(q.subjectId));
 return {questions,eligibility:{policyVersion:2,enrollmentDate:date,included,excluded,calendarSnapshot:scoped,computedAt:stamp()}};
}
async function attendanceCandidates(db,b,u){
 admin(u);
 const exam=await readExam(db,b.examId,u);
 if(exam.kind!=='simulation'||exam.state!=='final')fail(409,'Selecione um simulado finalizado.');
 const [students,classify]=await Promise.all([
  db.collection('students').where('classId','==',exam.classId).where('poloId','==',exam.poloId).get(),
  attendanceClassification(db,exam)
 ]);
 return {students:students.docs.filter(doc=>activeExamStudent(exam,doc.data())).flatMap(doc=>{
  const {pendingCount}=classify(doc);
  return pendingCount?[{id:doc.id,name:doc.data().fullname||'Aluno',pendingCount}]:[];
 }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))};
}

async function attendanceClassification(db,exam){
 const [events,decisions]=await Promise.all([
  db.collection('academicCalendars').where('classId','==',exam.classId).get(),
  db.collection('se7ExamAttendanceAuthorizations').where('examId','==',exam.id).get()
 ]);
 const calendar=events.docs.map(doc=>doc.data());
 const authorized=new Map(decisions.docs.map(doc=>[doc.data().studentId,doc.data()]));
 return doc=>{
  const authorization=authorized.get(doc.id);
  const authorizedCount=authorizedSubjects(exam,authorization).length;
  let pendingCount=0;
  try{
   const {eligibility}=examComposition(exam,doc.data(),calendar,authorization);
   pendingCount=eligibility.excluded.filter(item=>item.reason==='Reprovado por falta').length;
  }catch(error){
   if(error.status!==409)throw error;
   if(!authorizedCount)return {attendanceStatus:'review',pendingCount,authorizedCount};
  }
  return {attendanceStatus:pendingCount?'pending':authorizedCount?'authorized':'regular',pendingCount,authorizedCount};
 };
}

async function attendanceAuthorization(db,b,u,save){
 admin(u);
 const e=await readExam(db,b.examId,u);
 if(e.kind!=='simulation'||e.state!=='final')fail(409,'Selecione um simulado finalizado.');
 const studentId=validId(b.studentId),studentRef=db.collection('students').doc(studentId);
 const examRef=db.collection('se7Exams').doc(e.id),ref=authorizationRef(db,e.id,studentId);
 const calendar=db.collection('academicCalendars').where('classId','==',e.classId);
 const reason=save?txt(b.reason,300):'';
 return db.runTransaction(async tx=>{
  const [live,student,events,previous]=await Promise.all([tx.get(examRef),tx.get(studentRef),tx.get(calendar),tx.get(ref)]);
  if(live.data()?.revision!==e.revision)fail(409,'Simulado alterado. Atualize a lista.');
  if(!activeExamStudent(e,student.data()))fail(400,'Aluno não pertence à lista de matrículas ativas desta turma.');
  const {eligibility}=examComposition(e,student.data(),events.docs.map(d=>d.data()));
  const existing=authorizedSubjects(e,previous.data());
  const subjects=eligibility.excluded.filter(subject=>subject.reason==='Reprovado por falta')
   .map(({id,name})=>({id,name,authorized:existing.includes(id)}));
  const pending=subjects.filter(subject=>!subject.authorized);
  if(save&&pending.length){
   if(!Array.isArray(b.subjectIds)||pending.length!==b.subjectIds.length||!pending.every(subject=>b.subjectIds.includes(subject.id)))
    fail(409,'As disciplinas pendentes mudaram. Abra a autorização novamente.');
   const decision={examId:e.id,studentId,classId:e.classId,courseId:e.courseId,poloId:e.poloId,eventDate:e.eventDate,semester:e.semester,reason,actor:u.uid,at:stamp()};
   tx.set(ref,{...decision,subjectIds:[...existing,...pending.map(subject=>subject.id)]});
   tx.create(ref.collection('decisions').doc(),{...decision,subjectIds:pending.map(subject=>subject.id)});
   return {subjects:subjects.map(subject=>({...subject,authorized:true}))};
  }
  return {subjects};
 });
}

async function checkCorrectionAttendance(read,db,version,student,calendars,message){
 const subjects=authorizedSubjects(version,(await read(authorizationRef(db,version.examId,version.studentId))).data());
 if(subjects.some(id=>!version.attendanceAuthorizationIds?.includes(id)&&!version.questions.some(question=>question.subjectId===id))){
  fail(409,'Este cartão é da versão anterior à autorização. Gere uma versão atual da prova e do cartão.');
 }
 if(version.questions.some(q=>!subjects.includes(q.subjectId)&&attendanceRule(student,q.subjectName,calendars,{semester:version.semester}).failed))fail(409,message);
}

export async function authorizeReprint(db,b,u){
 admin(u);
 const exam=await readExam(db,b.examId,u);
 const studentId=validId(b.studentId);
 const reason=typeof b.reason==='string'?b.reason.trim():'';
 if(!reason||reason.length>300)fail(400,'Informe o motivo da reimpressão.');
 const binding=printBinding(db,exam.id,studentId);
 return db.runTransaction(async tx=>{
  const [bound,student,live]=await Promise.all([
   tx.get(binding),tx.get(db.collection('students').doc(studentId)),tx.get(db.collection('se7Exams').doc(exam.id))
  ]);
  if(!live.exists||live.data().revision!==exam.revision)fail(409,'Avaliação alterada. Atualize a lista.');
  printAllowed(live.data(),u);
  if(!activeExamStudent(exam,student.data()))fail(400,'Aluno não pertence à lista de matrículas ativas desta turma.');
  if(!bound.data()?.versionId)fail(409,'Ainda não houve emissão para este aluno.');
  if(bound.data().reprint?.available===true)return {reprintAllowed:true};
  const approval=binding.collection('reprintApprovals').doc();
  const reprint={available:true,id:approval.id,by:u.uid,at:stamp()};
  tx.update(binding,{reprint});
  tx.create(approval,{...reprint,reason});
  return {reprintAllowed:true};
 });
}

export async function printVersion(db,b,u){
 const e=await readExam(db,b.examId,u);
 printAllowed(e,u);
 if(!e.eventId)fail(409,'Vincule a avaliação ao calendário antes de imprimir.');
 const eventRef=db.collection('academicCalendars').doc(validId(e.eventId));
 const studentId=validId(b.studentId),sr=db.collection('students').doc(studentId),binding=printBinding(db,e.id,studentId);
 const inst=(await db.collection('config').doc('institution').get()).data()||{};
 const v=await db.runTransaction(async tx=>{
  const [live,studentSnap,bound,calendar,eventSnap,authorization]=await Promise.all([
   tx.get(db.collection('se7Exams').doc(e.id)),tx.get(sr),tx.get(binding),
   tx.get(db.collection('academicCalendars').where('classId','==',e.classId)),tx.get(eventRef),tx.get(authorizationRef(db,e.id,studentId))
  ]);
  const event=eventSnap.data();
  if(event?.classId!==e.classId||!event?.dates?.includes(e.eventDate))fail(409,'Data do calendário alterada. Atualize o vínculo da avaliação antes de imprimir.');
  printAllowed(e,u);
  const student=studentSnap.data();if(!e.poloId||!activeExamStudent(e,student))fail(400,'Aluno não pertence à lista de matrículas ativas desta turma.');if(live.data()?.revision!==e.revision||live.data()?.state!=='final')fail(409,'Prova alterada antes da impressão.');
  const prior=bound.data();
  if(u.role==='secretaria'&&prior?.versionId&&prior.reprint?.available!==true)
   fail(403,'Prova e cartão já emitidos. Solicite ao Master uma nova liberação.');
  const recordIssuance=version=>{
   const at=stamp();
   tx.set(binding,{versionId:version.id,revision:version.revision,lastIssuedAt:at,lastIssuedBy:u.uid,
    ...(prior?.reprint?{reprint:{...prior.reprint,available:false}}:{})});
   tx.create(db.collection('se7ExamPrintAudit').doc(),{versionId:version.id,examId:e.id,studentId,actor:u.uid,at,
    masterOverride:u.role==='master',reprintApprovalId:prior?.reprint?.available===true?prior.reprint.id:null});
   return version;
  };
  const events=calendar.docs.map(d=>({id:d.id,...d.data()}));
  const nominal=nominalQuestions(e,student,events,authorization.data());
  const attendanceAuthorizationIds=authorizedSubjects(e,authorization.data());
  const composition=hash(nominal.questions.map(q=>q.id).sort());
  const versionKey=[e.id,e.revision,studentSnap.id,composition];
  if(attendanceAuthorizationIds.some(id=>!nominal.questions.some(q=>q.subjectId===id)))versionKey.push(attendanceAuthorizationIds);
  const key=hash(versionKey),ref=db.collection('se7ExamVersions').doc(key),old=await tx.get(ref);
  if(bound.exists&&!b.newVersion){const original=await tx.get(db.collection('se7ExamVersions').doc(bound.data().versionId));if(original.exists&&original.data().studentId===studentSnap.id&&original.data().poloId===e.poloId){if(hash(original.data().questions.map(q=>q.id).sort())!==composition||attendanceAuthorizationIds.some(id=>!original.data().attendanceAuthorizationIds?.includes(id)&&!original.data().questions.some(q=>q.subjectId===id)))fail(409,'A elegibilidade do aluno mudou. Marque gerar versão atual e substitua a prova e o cartão antigos.');return recordIssuance(original.data());}}
  if(old.exists)return recordIssuance(old.data());
  const questions=variantQuestions(nominal.questions);
  if(e.kind==='simulation'){
   const bySubject=new Map();
   for(const q of questions){
    if(!bySubject.has(q.subjectId)){
     bySubject.set(q.subjectId,subjectTeachers(events,e,{id:q.subjectId,name:q.subjectName}));
    }
    const names=bySubject.get(q.subjectId);
    if(names.length)q.teacherNames=names;
   }
  }
  const token=randomBytes(24).toString('hex'),data={id:key,examId:e.id,revision:e.revision,poloId:e.poloId,poloName:e.poloName||'',studentId:studentSnap.id,studentName:student.fullname,studentCode:student.code||'',...Object.fromEntries(['teacherId','teacherName','courseId','courseName','classId','className','semester','title','kind','eventDate'].map(k=>[k,e[k]])),questions,eligibility:nominal.eligibility,attendanceAuthorizationIds,composition,token,createdAt:stamp()};tx.set(ref,data);tx.set(db.collection('se7ExamTokens').doc(token),{versionId:key});return recordIssuance(data);
 });return {version:{...v,questions:v.questions.map(({correct,sourceCorrect,...q})=>q)},institution:{logo:inst.examDocumentLogo||'/assets/se7-logo-document.png'}};
}
async function scanVersion(db,b,u){
 scanner(u);const token=String(b.qr||'').match(/^SE7:EXAM:1:([a-f0-9]{48}):CARD$/)?.[1];if(!token)fail(400,'QR Code não corresponde a um cartão-resposta SE7.');
 const tr=await doc(db,'se7ExamTokens',token),v=await doc(db,'se7ExamVersions',tr.versionId);assertExam(u,v);return v;
}
async function scanContext(db,b,u,withResult=false){const v=await scanVersion(db,b,u);
 const [s,scanCal,authorization,existing]=await Promise.all([doc(db,'students',v.studentId),db.collection('academicCalendars').where('classId','==',v.classId).get(),authorizationRef(db,v.examId,v.studentId).get(),withResult?db.collection('se7ExamResults').doc(v.id).get():Promise.resolve(null)]);
 if(!activeExamStudent(v,s))fail(403,'O aluno não pertence mais à lista de matrículas ativas desta turma.');
 await checkCorrectionAttendance(()=>authorization,db,v,s,scanCal.docs.map(d=>d.data()),'Cartão contém disciplina reprovada por falta. Gere uma nova versão da prova e do cartão.');
 if(Date.now()<Date.parse(v.eventDate+'T00:00:00-03:00'))fail(403,'Correção disponível a partir do dia da avaliação.');
 return {v,s,existing,start:{versionId:v.id,studentName:v.studentName,title:v.title,semester:v.semester,className:v.className||'',courseName:v.courseName||'',teacherName:v.teacherName||'',studentCode:v.studentCode||'',count:v.questions.length,subjects:v.questions.map(q=>q.subjectName),annulledQuestions:annulledQuestions(v)}};
}
export async function scanStart(db,b,u){if(b.geometryOnly===true){const v=await scanVersion(db,b,u);if(Date.now()<Date.parse(v.eventDate+'T00:00:00-03:00'))fail(403,'Correção disponível a partir do dia da avaliação.');return {count:v.questions.length};}return (await scanContext(db,b,u)).start;}
function imageOK(x){if(typeof x!=='string'||x.length>650000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(x))fail(400,'Envie uma foto JPEG de até 650 KB em texto.');return x;}
const types=['single','blank','multiple','rasura','unclear'];
const reviewRequired=v=>String(v.eventDate||'')>='2026-12-19';
const mayReview=(u,v,student,result)=>['master','secretaria'].includes(u.role)&&Boolean(result)&&result.versionId===v.id&&result.studentId===v.studentId&&v.questions.every(q=>student.grades?.[q.subjectId]?.examVersionId===v.id);

export async function stageScan(db,b,u){scanner(u);if(b.captureId&&!/^[a-f0-9-]{36}$/.test(b.captureId))fail(400,'Identificador de captura inválido.');const inputHash=hash([b.qr,b.image,b.answers]);const ref=b.captureId?db.collection('se7ExamScanPlans').doc(hash([u.uid,b.captureId])):db.collection('se7ExamScanPlans').doc();if(b.captureId){const old=await ref.get();if(old.exists){const p=old.data();if(p.actor!==u.uid||p.inputHash!==inputHash)fail(409,'Captura alterada. Faça uma nova leitura.');if(p.expiresAt<Date.now())fail(409,'Leitura expirada. Faça uma nova captura.');return p.preview;}}const {start,v,s,existing}=await scanContext(db,b,u,true),image=imageOK(b.image);if(!Array.isArray(b.answers)||b.answers.length!==v.questions.length)fail(400,'Quantidade de respostas incompatível.');const answers=b.answers.map(a=>{if(!types.includes(a.type)||a.type==='single'&&(!Number.isInteger(a.choice)||a.choice<0||a.choice>4))fail(400,'Leitura inválida.');return {type:a.type,choice:a.type==='single'?a.choice:null};});if(s.classId!==v.classId)fail(409,'Aluno mudou de turma. Solicite análise ao master.');const activitySubjects=[...new Map(v.questions.map(q=>[q.subjectId,q.subjectName]))].map(([id,name])=>({id,name,activity:String(s.grades?.[id]?.atividade??'')}));
 const priorResult=existing.data()||null,revisable=mayReview(u,v,s,priorResult);const preview={...start,planId:ref.id,answers,activitySubjects,revisable,priorAnswers:revisable?priorResult.answers:[],priorScores:revisable?priorResult.scores:{},reviewRequired:reviewRequired(v),existing:existing.exists||v.questions.some(q=>Boolean(s.grades?.[q.subjectId]?.examVersionId)),gradeWarning:v.questions.some(q=>s.grades?.[q.subjectId]?.avaliacao!==undefined&&s.grades[q.subjectId].avaliacao!==''),scores:answers.some((a,i)=>a.type==='unclear'&&!start.annulledQuestions.some(q=>q.index===i))?null:score(v.questions,answers,start.annulledQuestions)};const data={versionId:v.id,studentId:s.id,actor:u.uid,answers,image,priorGrades:hash(s.grades||{}),priorResultRevision:priorResult?.revision??null,createdAt:stamp(),expiresAt:Date.now()+30*60000,state:'preview',inputHash,preview};if(b.captureId){await db.runTransaction(async tx=>{const old=await tx.get(ref);if(old.exists){if(old.data().inputHash!==inputHash)fail(409,'Captura alterada.');return;}tx.set(ref,data);});}else await ref.set(data);return preview;}
export async function stageSavedScan(db,b,u){
 if(!['master','secretaria'].includes(u.role))fail(403,'Revisão restrita ao Master e à Secretaria.');
 const result=await doc(db,'se7ExamResults',b.id);
 assertExam(u,result);
 const [v,image]=await Promise.all([
  doc(db,'se7ExamVersions',result.versionId),
  doc(db,'se7ExamImages',result.versionId)
 ]);
 assertExam(u,v);
 const student=await doc(db,'students',v.studentId);
 if(!activeExamStudent(v,student)||!mayReview(u,v,student,result))fail(409,'O cartão deixou de estar vinculado às notas atuais do aluno.');
 if(image.studentId!==v.studentId)fail(409,'A foto não corresponde a este aluno.');
 const answers=result.answers;
 if(!Array.isArray(answers)||answers.length!==v.questions.length||answers.some(a=>!a||!types.includes(a.type)||
    a.type==='single'&&(!Number.isInteger(a.choice)||a.choice<0||a.choice>4)))
  fail(409,'Marcação anterior indisponível. Leia o cartão físico no corretor.');
 const ref=db.collection('se7ExamScanPlans').doc();
 const annulments=annulledQuestions(v);
 const activitySubjects=[...new Map(v.questions.map(q=>[q.subjectId,q.subjectName]))]
  .map(([id,name])=>({id,name,activity:String(student.grades?.[id]?.atividade??'')}));
 await ref.set({versionId:v.id,studentId:student.id,actor:u.uid,answers,savedReview:true,
  priorGrades:hash(student.grades||{}),priorResultRevision:result.revision??null,
  createdAt:stamp(),expiresAt:Date.now()+30*60000,state:'preview'});
 return {planId:ref.id,studentName:v.studentName,title:v.title,semester:v.semester,answers,
  subjects:v.questions.map(q=>q.subjectName),activitySubjects,annulledQuestions:annulments,
  existing:true,revisable:true,priorScores:result.scores,image:imageOK(image.image)};
}
export function resolveAnswers(answers,review={},annulments=[],strict=false,acceptRecorded=false){
 const ignored=new Set(annulments.map(q=>q.index));
 if(!review||typeof review!=='object'||Array.isArray(review))fail(400,'Conferência inválida.');
 return answers.map((a,i)=>{
  if(ignored.has(i))return a;
  const edited=Object.hasOwn(review,i);
  if(!strict&&a.type!=='unclear')return a;
  if(!edited&&(a.type==='single'||acceptRecorded&&a.type!=='unclear'))return a;
  const x=review[i];
  if(!x||!types.includes(x.type)||x.type==='unclear'||x.type==='single'&&(!Number.isInteger(x.choice)||x.choice<0||x.choice>4))fail(400,strict?'Confira a marcação da questão '+(i+1)+' antes de registrar.':'Confira somente as questões de leitura duvidosa.');
  return {type:x.type,choice:x.type==='single'?x.choice:null};
 });
}
export async function reviewScan(db,b,u){scanner(u);const p=await doc(db,'se7ExamScanPlans',b.planId);if(p.actor!==u.uid)fail(403,'Leitura de outro operador.');if(p.expiresAt<Date.now())fail(409,'Leitura expirada.');const v=await doc(db,'se7ExamVersions',p.versionId);return {studentName:v.studentName,title:v.title,semester:v.semester,scores:score(v.questions,resolveAnswers(p.answers,b.review,annulledQuestions(v),reviewRequired(v)||b.confirmRead===true,p.savedReview),annulledQuestions(v))};}
export async function scanStatus(db,b,u){scanner(u);const p=await doc(db,'se7ExamScanPlans',b.planId);if(p.actor!==u.uid)fail(403,'Leitura de outro operador.');if(p.state!=='done')return {done:false,expired:p.expiresAt<Date.now()};const r=await doc(db,'se7ExamResults',p.versionId);return {done:true,ok:true,duplicate:true,resultId:r.versionId,studentName:r.studentName||p.preview?.studentName||'',scores:r.scores};}
function validateActivityGrades(input,scores){
 if(input===undefined)return {};
 if(!input||typeof input!=='object'||Array.isArray(input))fail(400,'Informe as notas de atividade por disciplina.');
 const ids=Object.keys(scores);
 if(Object.keys(input).length!==ids.length||ids.some(id=>!Object.hasOwn(input,id)))fail(400,'Informe uma nota de atividade para cada disciplina do cartão.');
 return Object.fromEntries(ids.map(id=>{
  const raw=input[id];
  const value=typeof raw==='string'||typeof raw==='number'?String(raw).trim().replace(',','.'):'';
  if(!/^\d+(?:\.\d{1,2})?$/.test(value)||Number(value)>5)fail(400,'A nota de atividade deve estar entre 0 e 5, com até duas casas decimais.');
  return [id,Number(value)];
 }));
}
export async function commitScan(db,b,u){scanner(u);const pr=db.collection('se7ExamScanPlans').doc(validId(b.planId)),p=await doc(db,'se7ExamScanPlans',b.planId);if(p.actor!==u.uid)fail(403,'Leitura de outro operador.');if(p.state==='done'){const r=await doc(db,'se7ExamResults',p.versionId);return {ok:true,duplicate:true,resultId:p.versionId,studentName:p.preview?.studentName||'',scores:r.scores,activityGrades:r.activityGrades||{}};}if(p.expiresAt<Date.now())fail(409,'Leitura expirada. Envie a foto novamente.');const v=await doc(db,'se7ExamVersions',p.versionId);assertExam(u,v);if(p.savedReview&&b.reviseExisting!==true)fail(409,'Use a confirmação de revisão do cartão.');const strict=reviewRequired(v)||b.confirmRead===true,annulments=annulledQuestions(v);if(reviewRequired(v)&&b.confirmRead!==true)fail(409,'Atualize o Corretor de Provas e confirme as marcações antes de lançar.');const answers=resolveAnswers(p.answers,b.review,annulments,strict,p.savedReview),scores=score(v.questions,answers,annulments),activityGrades=b.reviseExisting===true?validateActivityGrades(Object.keys(b.activityGrades||{}).length?b.activityGrades:undefined,scores):validateActivityGrades(b.activityGrades,scores),rr=db.collection('se7ExamResults').doc(v.id),sr=db.collection('students').doc(v.studentId),ir=db.collection('se7ExamImages').doc(v.id);
 const result=await db.runTransaction(async tx=>{const [live,s,old,oldImage]=await Promise.all([tx.get(pr),tx.get(sr),tx.get(rr),b.reviseExisting===true?tx.get(ir):Promise.resolve(null)]);if(live.data()?.state==='done')return {ok:true,duplicate:true,resultId:v.id,scores:old.data()?.scores,activityGrades:old.data()?.activityGrades||{}};if(!activeExamStudent(v,s.data()))fail(409,'O aluno não pertence mais à lista de matrículas ativas desta turma.');if(hash(s.data().grades||{})!==p.priorGrades)fail(409,'Notas alteradas desde a prévia. Refaça a leitura para conferir.');const [currentCalendar,authorization]=await Promise.all([tx.get(db.collection('academicCalendars').where('classId','==',v.classId)),tx.get(authorizationRef(db,v.examId,v.studentId))]);await checkCorrectionAttendance(()=>authorization,db,v,s.data(),currentCalendar.docs.map(d=>d.data()),'Frequência alterada: disciplina reprovada por falta. Gere nova prova e cartão.');if(b.reviseExisting===true&&!old.exists)fail(409,'Não há correção anterior para revisar.');if(p.savedReview&&(!oldImage?.exists||oldImage.data().studentId!==v.studentId))fail(409,'A foto salva não está mais disponível.');const revising=old.exists&&b.reviseExisting===true;if(revising){if(!mayReview(u,v,s.data(),old.data())||p.priorResultRevision!==(old.data().revision??null))fail(409,'Resultado alterado ou não vinculado à versão original. Solicite análise ao master.');if(b.confirmRead!==true||!b.replaceGrades||!String(b.reason||'').trim())fail(400,'Confirme a revisão e informe o motivo.');if(Object.keys(activityGrades).length)fail(400,'A revisão preserva as notas de atividade.');}else if(old.exists||Object.keys(scores).some(id=>Boolean(s.data().grades?.[id]?.examVersionId)))fail(409,'Cartão já corrigido. A nota da prova é permanente fora da revisão autorizada.');const warning=Object.keys(scores).some(id=>s.data().grades?.[id]?.avaliacao!==undefined&&s.data().grades[id].avaliacao!=='');const activityChanged=Object.entries(activityGrades).some(([id,value])=>{
  const prior=String(s.data().grades?.[id]?.atividade??'').trim().replace(',','.');
  return prior!==''&&Number(prior)!==value;
 });
 if((warning||activityChanged)&&!b.replaceGrades)fail(409,'Já existe nota registrada. Confirme a substituição.');if((warning||activityChanged)&&!String(b.reason||'').trim())fail(400,'Informe o motivo da substituição.');const grades={...s.data().grades};for(const [id,val] of Object.entries(scores)){const g=grades[id]||{};const activityValue=Object.hasOwn(activityGrades,id)?String(activityGrades[id]):g.atividade;
 const activity=Number(String(activityValue??'').replace(',','.'));
 grades[id]={...g,...(Object.hasOwn(activityGrades,id)?{atividade:activityValue}:{}),avaliacao:String(val.grade),final:activityValue!==undefined&&activityValue!==''&&Number.isFinite(activity)?String(Math.round((activity+val.grade)*100)/100):'',salvo:true,teacherId:v.teacherId||'',teacherName:v.teacherName||'',examVersionId:v.id,examCorrectedAt:stamp()};}const r={poloId:v.poloId||'',teacherId:v.teacherId||'',teacherName:v.teacherName||'',versionId:v.id,studentId:v.studentId,examId:v.examId,title:v.title,semester:v.semester,eventDate:v.eventDate,answers,scores,annulledQuestions:annulments,activityGrades:revising?Object.fromEntries(Object.keys(scores).filter(id=>String(grades[id]?.atividade??'').trim()!==''&&Number.isFinite(Number(String(grades[id].atividade).replace(',','.')))).map(id=>[id,Number(String(grades[id].atividade).replace(',','.'))])):activityGrades,confirmedReadAt:strict?stamp():null,readReview: strict ? {automaticAnswers:p.savedReview?(old.data()?.readReview?.automaticAnswers??null):p.answers,manualIndexes:[...new Set([...(p.savedReview?old.data()?.readReview?.manualIndexes||[]:[]),...answers.flatMap((_,i)=>!annulments.some(a=>a.index===i)&&Object.hasOwn(b.review||{},i)?[i]:[])])],confirmedBy:u.uid}:null,...(revising?{originalCorrectedAt:old.data().originalCorrectedAt||old.data().correctedAt,reviewedAt:stamp(),reviewedBy:u.uid}:{}),correctedAt:stamp(),correctedBy:u.uid,reason:String(b.reason||'').slice(0,1000),revision:(old.data()?.revision||0)+1};tx.update(sr,{grades});if(revising){const auditRef=db.collection('se7ExamCorrectionAudit').doc();if(oldImage.exists)tx.create(db.collection('se7ExamCorrectionAuditImages').doc(auditRef.id),{...oldImage.data(),versionId:v.id,archivedAt:stamp()});tx.create(auditRef,{versionId:v.id,studentId:v.studentId,actor:u.uid,at:stamp(),reason:r.reason,previous:old.data(),newScores:scores,newAnswers:answers,previousImageId:oldImage.exists?auditRef.id:null});tx.set(rr,r);if(!p.savedReview)tx.set(ir,{studentId:v.studentId,image:p.image,updatedAt:stamp()});}else{tx.create(rr,r);tx.create(ir,{studentId:v.studentId,image:p.image,updatedAt:stamp()});}tx.update(pr,{state:'done',image:F.delete(),finishedAt:stamp()});return {ok:true,resultId:v.id,activityGrades:r.activityGrades,revised:revising};});if(!result.duplicate&&v.kind==='simulation'){
 const current=await db.collection('se7Exams').doc(v.examId).get().catch(error=>{
  console.warn('Falha ao consultar o simulado corrigido',v.examId,error.message);
  return null;
 });
 if(current?.exists)await refreshExamClosure(db,{...current.data(),id:current.id});
}
const jobs=[];if(!result.duplicate){const ids=Object.keys(scores);for(let i=0;i<ids.length;i+=4){const batch=await Promise.all(ids.slice(i,i+4).map(id=>gradeEmail(db,v.studentId,id,u).catch(()=>({jobs:[]}))));for(const r of batch)jobs.push(...r.jobs);}}return {...result,studentName:v.studentName,scores:result.scores||scores,activityGrades:result.activityGrades||activityGrades,jobs};}
export async function gradeAttendanceAuthorizations(db,b,u){
 if(!['aluno','master','secretaria','financeiro'].includes(u.role))fail(403,'Acesso restrito às notas do aluno.');
 const id=validId(u.role==='aluno'?u.studentId:b.studentId);
 const student=await doc(db,'students',id);
 assertStudent(u,student);
 const byVersion=new Map();
 for(const [subjectId,grade] of Object.entries(student.grades||{})){
  const versionId=grade?.examVersionId;
  if(typeof versionId!=='string'||!/^[-A-Za-z0-9_.:]{1,128}$/.test(versionId))continue;
  if(!byVersion.has(versionId))byVersion.set(versionId,[]);
  byVersion.get(versionId).push(subjectId);
 }
 const rows=await Promise.all([...byVersion].map(async ([versionId,subjectIds])=>{
  const [versionDoc,resultDoc]=await Promise.all([
   db.collection('se7ExamVersions').doc(versionId).get(),
   db.collection('se7ExamResults').doc(versionId).get()
  ]);
  const version=versionDoc.data(),result=resultDoc.data();
  if(version?.studentId!==id||version.kind!=='simulation'||version.courseId!==student.courseId||
     version.classId!==student.classId||!version.semester||
     result?.studentId!==id||result.versionId!==versionId||result.examId!==version.examId)return [];
  const corrected=subjectIds.filter(subjectId=>Object.hasOwn(result.scores||{},subjectId));
  if(!corrected.length)return [];
  const printed=new Set(version.attendanceAuthorizationIds||[]);
  if(corrected.some(subjectId=>!printed.has(subjectId))){
   const decision=(await authorizationRef(db,version.examId,id).get()).data();
   if(decision?.studentId===id&&decision.examId===version.examId){
    for(const subjectId of authorizedSubjects(version,decision)||[])printed.add(subjectId);
   }
  }
  return corrected.filter(subjectId=>printed.has(subjectId))
   .map(subjectId=>[subjectId,{semester:version.semester,versionId}]);
 }));
 return {authorizations:Object.fromEntries(rows.flat())};
}
export async function results(db,u,b={}){if(u.role==='aluno'){const all=await db.collection('se7ExamResults').where('studentId','==',u.studentId).get();return {results:all.docs.map(d=>{const r=d.data(),s=schedule(r.eventDate),now=Date.now();return {...r,id:d.id,keyAvailable:now>=s.keyStart&&now<s.keyEnd,keyAvailableAt:s.keyStart,keyExpiresAt:s.keyEnd,serverTime:now};})};}scanner(u);if(b.examId){await readExam(db,validId(b.examId),u);const list=await db.collection('se7ExamResults').where('examId','==',validId(b.examId)).get();return {results:list.docs.map(d=>({id:d.id,...d.data()}))};}return {results:[]};}
export async function resultDetail(db,b,u){const r=await doc(db,'se7ExamResults',b.id);if(u.role==='aluno'){if(r.studentId!==u.studentId)fail(403,'Resultado de outro aluno.');}else scanner(u);if(u.role!=='aluno')assertExam(u,r);const v=await doc(db,'se7ExamVersions',r.versionId),p=await doc(db,'se7ExamImages',r.versionId),s=schedule(r.eventDate),show=u.role==='master'||Date.now()>=s.keyStart&&Date.now()<s.keyEnd;const markedAnswers=v.questions.map((q,index)=>{
 const answer=r.answers?.[index];
 const automatic=r.readReview?.automaticAnswers?.[index];
 const manual=r.readReview?.manualIndexes?.includes(index)||
  Boolean(answer&&automatic&&(automatic.type!==answer.type||automatic.choice!==answer.choice));
 return {number:index+1,subjectName:q.subjectName,type:answer?.type??null,choice:answer?.choice??null,
  manual,annulled:(r.annulledQuestions||[]).some(a=>a.index===index)};
 });return {result:r,image:p.image,markedAnswers,canReviewSaved:['master','secretaria'].includes(u.role),questions:show?v.questions.map((q,index)=>({text:q.text,options:q.options,correct:(r.annulledQuestions||[]).some(a=>a.index===index)?null:q.correct,annulled:(r.annulledQuestions||[]).some(a=>a.index===index),subjectName:q.subjectName})):null,keyAvailable:show};}
export async function point(db,u,b){const t=await teacher(db,u,b.teacherId);if(!['professor','master'].includes(u.role))fail(403,'Acesso restrito.');const [logs,pays]=await Promise.all([db.collection('teacherManualLogs').where('professorId','==',t.id).get(),db.collection('teacherMonthlyPayments').where('professorId','==',t.id).get()]);return {teacher:t,logs:logs.docs.map(d=>({id:d.id,...d.data()})).sort((a,b)=>String(a.data||a.date).localeCompare(String(b.data||b.date))),payments:pays.docs.map(d=>({id:d.id,...d.data()}))};}
export async function verify(db,b,u){const m=String(b.qr||'').match(/^SE7:EXAM:1:([a-f0-9]{48}):(CARD|P[1-9][0-9]{0,2})$/);if(!m)fail(400,'QR de documento inválido.');const t=await doc(db,'se7ExamTokens',m[1]),v=await doc(db,'se7ExamVersions',t.versionId);if(u.role==='aluno'){if(v.studentId!==u.studentId)fail(403,'Documento de outro aluno.');}else{staff(u);assertExam(u,v);if(u.role==='professor'){const teacherData=await teacher(db,u);if(teacherData.id!==v.teacherId)fail(403,'Documento de outro professor.');}}return {valid:true,studentName:v.studentName,title:v.title,semester:v.semester,className:v.className,eventDate:v.eventDate,revision:v.revision,page:m[2],versionId:v.id};}
export async function removeDraft(db,b,u){staff(u);const id=validId(b.id),ref=db.collection('se7Exams').doc(id);const e=await readExam(db,id,u);if(e.state!=='draft')fail(409,'Somente avaliações em rascunho podem ser excluídas.');if(e.revision!==b.revision)fail(409,'Esta avaliação foi alterada. Atualize a lista antes de excluir.');const versions=await db.collection('se7ExamVersions').where('examId','==',id).limit(1).get();if(!versions.empty)fail(409,'Esta avaliação já possui provas impressas e não pode ser excluída.');await db.runTransaction(async tx=>{const snap=await tx.get(ref);if(!snap.exists||snap.data().state!=='draft'||snap.data().revision!==b.revision)fail(409,'O rascunho foi alterado. Atualize a lista.');tx.delete(ref);});return {deleted:true,id};}
export async function dispatch(db,auth,b,u){if(u.role==='aluno'&&u.student?.portalMustChangePassword)fail(403,'Defina sua nova senha antes de consultar avaliações.');switch(b.action){case 'exam-verify':return verify(db,b,u);case 'exam-bind':return bind(db,auth,b,u);case 'exam-catalog':return catalog(db,u);case 'exam-save':return save(db,b,u);case 'exam-delete':return removeDraft(db,b,u);case 'exam-get':return publicExam(await readExam(db,b.id,u),u);case 'exam-attendance-candidates':return attendanceCandidates(db,b,u);case 'exam-attendance-authorization':return attendanceAuthorization(db,b,u,false);case 'exam-attendance-authorize':return attendanceAuthorization(db,b,u,true);case 'exam-roster':return roster(db,b,u);case 'exam-print':return printVersion(db,b,u);case 'exam-reprint-authorize':return authorizeReprint(db,b,u);case 'exam-scan-saved':return stageSavedScan(db,b,u);case 'exam-scan-review':return reviewScan(db,b,u);case 'exam-scan-status':return scanStatus(db,b,u);case 'exam-scan-start':return scanStart(db,b,u);case 'exam-scan-preview':return stageScan(db,b,u);case 'exam-scan-commit':return commitScan(db,b,u);case 'exam-grade-authorizations':return gradeAttendanceAuthorizations(db,b,u);case 'exam-results':return results(db,u,b);case 'exam-result':return resultDetail(db,b,u);case 'exam-point':return point(db,u,b);default:fail(400,'Operação de avaliação desconhecida.');}}
