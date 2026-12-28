import {saveGradeWithEmail} from '../server/email.mjs';
import test from 'node:test';import assert from 'node:assert/strict';import {nominalQuestions,printVersion,score,scanStart,dispatch,stageScan,commitScan,resultDetail,results} from '../server/exams.mjs';
const qs=['sus','socorros'].flatMap(id=>[1,2].map(n=>({id:id+n,subjectId:id,subjectName:id==='sus'?'Legislação do SUS':'Primeiros Socorros',text:id+n,options:['a','b','c','d','e'],correct:0,fixed:false})));
const exam={id:'e',state:'final',revision:1,kind:'simulation',poloId:'p',courseId:'c',classId:'g',eventId:'sim',eventDate:'2026-12-19',semester:'2026/2',title:'Simulado',questions:qs};
const lesson=(subject,dates)=>({poloId:'p',classId:'g',courseId:'c',semestre:'2026.2',eventType:'lesson',subject,dates});
const calendars=[lesson('Legislação do SUS',['2026-08-08','2026-08-15','2026-08-22']),lesson('Primeiros Socorros',['2026-10-17','2026-10-24','2026-10-31'])];
const student={id:'s',fullname:'Aluna Teste',status:'Ativa',poloId:'p',classId:'g',courseId:'c',enrollmentDate:'2026-10-16'};
test('ingresso tardio inclui somente disciplinas elegíveis; fronteira da segunda aula e calendário fora de ordem',()=>{const result=nominalQuestions(exam,student,calendars);assert.deepEqual(result.questions.map(q=>q.subjectId),['socorros','socorros']);assert.equal(result.eligibility.excluded[0].id,'sus');for(const date of ['2026-08-09','2026-08-15'])assert.equal(nominalQuestions(exam,{...student,enrollmentDate:date},calendars).questions.length,4);assert.equal(nominalQuestions(exam,{...student,enrollmentDate:'2026-08-16'},calendars).questions.length,2);assert.equal(nominalQuestions(exam,{...student,enrollmentDate:'2026-01-01'},calendars.map(c=>({...c,dates:[...c.dates].reverse()}))).questions.length,4);});
test('dados incompletos e ausência de disciplinas não produzem prova indevida',()=>{for(const date of ['', '2026-02-31','2026-12-20'])assert.throws(()=>nominalQuestions(exam,{...student,enrollmentDate:date},calendars),e=>e.status===409);assert.throws(()=>nominalQuestions(exam,student,calendars.slice(1)),/calendário da disciplina/);assert.throws(()=>nominalQuestions(exam,student,calendars.map(c=>({...c,poloId:'outro'}))),/calendário/);assert.deepEqual(nominalQuestions({...exam,kind:'single'},student,[]).questions,qs);});
function fixture(){const data=new Map([['se7Exams/e',structuredClone(exam)],['students/s',structuredClone(student)],['academicCalendars/sim',{classId:'g',dates:['2026-12-19']}],...calendars.map((c,i)=>['academicCalendars/l'+i,c])]);let auto=0;const snap=p=>({id:p.split('/').at(-1),exists:data.has(p),data:()=>data.get(p)});const doc=p=>({id:p.split('/').at(-1),get:async()=>snap(p),set:async d=>data.set(p,d),update:async d=>{
 const value={...data.get(p)};
 for(const [key,change] of Object.entries(d)){
  if(key.startsWith('grades.'))value.grades={...value.grades,[key.slice(7)]:change};
  else value[key]=change;
 }
 data.set(p,value);
},collection:n=>collection(p+'/'+n)});const collection=(n,filters=[])=>({doc:id=>doc(n+'/'+(id||'a'+(++auto))),add:async d=>data.set(n+'/a'+(++auto),d),where:(k,op,v)=>collection(n,[...filters,[k,v]]),get:async()=>({docs:[...data].filter(([p,d])=>p.startsWith(n+'/')&&filters.every(([k,v])=>d[k]===v)).map(([p])=>snap(p))})});return {data,collection,runTransaction:async fn=>fn({get:r=>r.get(),set:(r,d)=>r.set(d),create:(r,d)=>r.set(d),update:(r,d)=>r.update(d)})};}
test('versão persistida e QR conservam questões, cartão e gabarito após alteração do calendário',async t=>{t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});const db=fixture(),u={role:'master',uid:'m'},first=await printVersion(db,{examId:'e',studentId:'s'},u),v=first.version;assert.equal(v.questions.length,2);assert(v.questions.every(q=>q.correct===undefined));const stored=db.data.get('se7ExamVersions/'+v.id);assert.equal(stored.eligibility.excluded[0].id,'sus');assert.deepEqual(Object.keys(score(stored.questions,stored.questions.map(q=>({type:'single',choice:q.correct})))),['socorros']);const realNow=Date.now;try{Date.now=()=>Date.parse('2026-12-19T12:00:00Z');const scan=await scanStart(db,{qr:'SE7:EXAM:1:'+v.token+':CARD'},u);assert.equal(scan.count,2);assert(scan.subjects.every(s=>s==='Primeiros Socorros'));}finally{Date.now=realNow;}db.data.get('academicCalendars/l0').description='Descrição atualizada';const reprint=await printVersion(db,{examId:'e',studentId:'s'},u);assert.equal(reprint.version.id,v.id);assert.equal(reprint.version.questions.length,2);assert.equal(reprint.version.token,v.token);db.data.get('academicCalendars/sim').dates=[];await assert.rejects(printVersion(db,{examId:'e',studentId:'s'},u),/Data do calendário alterada/);});

test('reprovação por falta exclui disciplina; cartão antigo bloqueado e versão atual contém apenas elegíveis',async t=>{t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});const db=fixture(),u={role:'master',uid:'m'};db.data.get('students/s').enrollmentDate='2026-01-01';const before=await printVersion(db,{examId:'e',studentId:'s'},u);assert.equal(before.version.questions.length,4);db.data.get('students/s').attendance={'2026-08-08':{status:'Falta'},'2026-08-15':{status:'Falta',justified:true}};await assert.rejects(printVersion(db,{examId:'e',studentId:'s'},u),/elegibilidade/);const current=await printVersion(db,{examId:'e',studentId:'s',newVersion:true},u);assert.equal(current.version.questions.length,2);assert.notEqual(current.version.id,before.version.id);assert(current.version.questions.every(q=>q.subjectId==='socorros'));assert.equal(current.version.eligibility.excluded[0].reason,'Reprovado por falta');await assert.rejects(scanStart(db,{qr:'SE7:EXAM:1:'+before.version.token+':CARD'},u),/reprovada por falta/);db.data.get('students/s').attendance['2026-08-15'].status='Presente';const restored=await printVersion(db,{examId:'e',studentId:'s',newVersion:true},u);assert.equal(restored.version.questions.length,4);});

test('Direção autoriza as disciplinas cursadas, substitui cartão parcial e corrige sem alterar frequência',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});
 const db=fixture(),master={role:'master',uid:'m'},secretaria={role:'secretaria',uid:'sec',profile:{poloId:'p'}};
 const attendance={'2026-08-08':{status:'Falta'},'2026-08-15':{status:'Falta',justified:true}};
 Object.assign(db.data.get('students/s'),{enrollmentDate:'2026-01-01',attendance});
 const payload={examId:'e',studentId:'s'},partial=await printVersion(db,payload,master);
 db.data.set('students/sem-pendencia',{...student,fullname:'Aluno sem pendência'});
 const candidates={action:'exam-attendance-candidates',examId:'e'};
 await assert.rejects(dispatch(db,null,candidates,secretaria),/master/);
 assert.deepEqual((await dispatch(db,null,candidates,master)).students,[{id:'s',name:student.fullname,pendingCount:1}]);
 const rosterRequest={action:'exam-roster',id:'e',includeAttendance:true};
 const before=(await dispatch(db,null,rosterRequest,secretaria)).students;
 assert.equal(before.find(row=>row.id==='s').attendanceStatus,'pending');
 assert.equal(before.find(row=>row.id==='sem-pendencia').attendanceStatus,'regular');
 const approve={...payload,action:'exam-attendance-authorize',subjectIds:['sus'],reason:'Avaliação autorizada pela Direção'};
 await assert.rejects(dispatch(db,null,approve,secretaria),/master/);
 const preview=await dispatch(db,null,{...payload,action:'exam-attendance-authorization'},master);
 assert.deepEqual(preview.subjects,[{id:'sus',name:'Legislação do SUS',authorized:false}]);
 await assert.rejects(dispatch(db,null,{...approve,subjectIds:['socorros']},master),/mudaram/);
 const approved=await dispatch(db,null,approve,master);
 assert(approved.subjects[0].authorized);
 assert.deepEqual((await dispatch(db,null,candidates,master)).students,[]);
 const after=(await dispatch(db,null,rosterRequest,secretaria)).students;
 assert.equal(after.find(row=>row.id==='s').attendanceStatus,'authorized');
 assert.equal(after.find(row=>row.id==='s').status,'Ativa');
 assert.equal(after.find(row=>row.id==='sem-pendencia').attendanceStatus,'regular');
 await dispatch(db,null,approve,master);
 assert.equal([...db.data.keys()].filter(key=>key.includes('/decisions/')).length,1);
 await assert.rejects(scanStart(db,{qr:'SE7:EXAM:1:'+partial.version.token+':CARD'},master),/versão anterior/);
 await assert.rejects(printVersion(db,payload,master),/elegibilidade/);
 await dispatch(db,null,{...payload,action:'exam-reprint-authorize',reason:'Substituição do cartão parcial'},master);
 const {version}=await printVersion(db,{...payload,newVersion:true},secretaria);
 assert.equal(version.questions.length,4);
 assert.equal((await scanStart(db,{qr:'SE7:EXAM:1:'+version.token+':CARD'},secretaria)).count,4);
 const stored=db.data.get('se7ExamVersions/'+version.id);
 const plan=await stageScan(db,{qr:'SE7:EXAM:1:'+version.token+':CARD',image:'data:image/jpeg;base64,ZmFrZQ==',
  answers:stored.questions.map(question=>({type:'single',choice:question.correct}))},secretaria);
 assert.deepEqual(plan.activitySubjects.map(subject=>subject.id),['sus','socorros']);
 await assert.rejects(commitScan(db,{planId:plan.planId,confirmRead:true,activityGrades:{sus:4}},secretaria),/cada disciplina/);
 await assert.rejects(commitScan(db,{planId:plan.planId,confirmRead:true,activityGrades:{sus:6,socorros:4}},secretaria),/entre 0 e 5/);
 assert.equal(db.data.get('students/s').grades,undefined);
 const result=await commitScan(db,{planId:plan.planId,confirmRead:true,activityGrades:{sus:'4,25',socorros:0}},secretaria);
 assert.equal(result.scores.sus.grade,5);
 assert.equal(db.data.get('students/s').grades.sus.atividade,'4.25');
 assert.equal(db.data.get('students/s').grades.sus.final,'9.25');
 assert.equal(db.data.get('students/s').grades.socorros.atividade,'0');
 const retry=await commitScan(db,{planId:plan.planId},secretaria);
 assert.equal(retry.activityGrades.sus,4.25);
 assert.equal(db.data.get('students/s').grades.sus.avaliacao,'5');
 assert.deepEqual(db.data.get('students/s').attendance,attendance);
 const image='data:image/jpeg;base64,ZmFrZQ==';
 const owner={role:'aluno',studentId:'s'};
 assert.equal((await resultDetail(db,{id:version.id},owner)).image,image);
 await assert.rejects(resultDetail(db,{id:version.id},{...owner,studentId:'outra'}),/outro aluno/);
 const second=await stageScan(db,{qr:'SE7:EXAM:1:'+version.token+':CARD',image:'data:image/jpeg;base64,YQ==',
  answers:stored.questions.map(()=>({type:'blank'}))},master);
 assert.equal(second.existing,true);
 await assert.rejects(commitScan(db,{planId:second.planId,confirmRead:true,review:Object.fromEntries(stored.questions.map((q,i)=>[i,{type:'blank'}])),replaceGrades:true,reason:'Segunda correção'},master),/permanente/);
 db.data.set('teachers/prof',{courseId:'c',fullname:'Docente'});
 db.data.set('courses/c',{subjects:[{id:'sus',name:'Legislação do SUS'}]});
 db.data.get('academicCalendars/sim').eventType='simulation';
 t.mock.timers.setTime(Date.parse('2026-12-20T11:00:00Z'));
 const edited=await saveGradeWithEmail(db,{studentId:'s',subjectId:'sus',teacherId:'prof',activityOnly:true,
  grade:{atividade:'3,5',avaliacao:'0',final:'0'}},secretaria);
 assert.equal(edited.grade.atividade,'3.5');
 assert.equal(edited.grade.avaliacao,'5');
 assert.equal(edited.grade.final,'8.5');
 assert.equal(edited.grade.examVersionId,version.id);
 assert.equal((await resultDetail(db,{id:version.id},owner)).image,image);
 const reviewPlan=await stageScan(db,{qr:'SE7:EXAM:1:'+version.token+':CARD',image:'data:image/jpeg;base64,YQ==',answers:stored.questions.map(()=>({type:'blank'}))},secretaria);
 assert.equal(reviewPlan.revisable,true);
 const confirmed=Object.fromEntries(stored.questions.map((q,i)=>[i,{type:'single',choice:i===0?(q.correct+1)%5:q.correct}]));
 const revised=await commitScan(db,{planId:reviewPlan.planId,confirmRead:true,review:confirmed,reviseExisting:true,replaceGrades:true,activityGrades:{},reason:'Conferência física das marcações'},secretaria);
 assert.equal(revised.revised,true);
 assert.equal(db.data.get('students/s').grades.sus.atividade,'3.5');
 assert.equal(db.data.get('students/s').grades.sus.avaliacao,'2.5');
 assert.equal(db.data.get('students/s').grades.sus.final,'6');
 assert.equal((await resultDetail(db,{id:version.id},owner)).image,'data:image/jpeg;base64,YQ==');
 assert.equal((await results(db,owner)).results.length,1);
 const audit=[...db.data.entries()].find(([key])=>key.startsWith('se7ExamCorrectionAudit/'))?.[1];
 assert.equal(audit.previous.scores.sus.grade,5);
 assert.equal(audit.newScores.sus.grade,2.5);
 assert.equal(db.data.get('se7ExamCorrectionAuditImages/'+audit.previousImageId).image,image);

});

test('matrícula anterior a 2026/1 sai da lista e não permite impressão ou correção',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});
 const db=fixture(),master={role:'master',uid:'m'},payload={examId:'e',studentId:'s'};
 const {version}=await printVersion(db,payload,master);
 db.data.get('students/s').legacyStudent=true;
 const {students}=await dispatch(db,null,{action:'exam-roster',id:'e'},master);
 assert.deepEqual(students,[]);
 await assert.rejects(printVersion(db,payload,master),/não pertence/);
 const qr='SE7:EXAM:1:'+version.token+':CARD';
 assert.deepEqual(await scanStart(db,{qr,geometryOnly:true},master),{count:version.questions.length});
 await assert.rejects(stageScan(db,{qr,image:'data:image/jpeg;base64,YQ==',answers:version.questions.map(()=>({type:'blank'}))},master),/não pertence/);
 await assert.rejects(scanStart(db,{qr:'SE7:EXAM:1:'+version.token+':CARD'},master),/não pertence/);
 await assert.rejects(dispatch(db,null,{...payload,action:'exam-attendance-authorization'},master),/não pertence/);
});

test('lista nominal inclui somente matrículas ativas do curso, polo e turma', async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});
 const db=fixture(),master={role:'master',uid:'m'};
 db.data.set('students/ativo',{...student,status:'Ativo'});
 db.data.set('students/transferido',{...student,status:'Transferido'});
 db.data.set('students/cancelado',{...student,status:'Cancelado'});
 db.data.set('students/sem-status',{...student,status:undefined});
 db.data.set('students/outro-polo',{...student,poloId:'outro'});
 db.data.set('students/outra-turma',{...student,classId:'outra'});
 db.data.set('students/outro-curso',{...student,courseId:'outro'});
 const {students}=await dispatch(db,null,{action:'exam-roster',id:'e'},master);
 assert.deepEqual(students.map(item=>item.id).sort(),['ativo','s']);
 for(const studentId of ['transferido','cancelado','sem-status']){
  await assert.rejects(printVersion(db,{examId:'e',studentId},master),/matrículas ativas/);
 }
 const {version}=await printVersion(db,{examId:'e',studentId:'s'},master);
 db.data.get('students/s').status='Transferida';
 await assert.rejects(scanStart(db,{qr:'SE7:EXAM:1:'+version.token+':CARD'},master),/matrículas ativas/);
});


test('primeira emissão, bloqueio legado e reimpressão única autorizada pelo Master',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});
 const db=fixture(),master={role:'master',uid:'m'},secretaria={role:'secretaria',uid:'sec',profile:{poloId:'p'}};
 const payload={examId:'e',studentId:'s'};
 const printRequest={...payload,action:'exam-print'};
 const approve={...payload,action:'exam-reprint-authorize',reason:'Nova via autorizada'};
 const rosterRequest={action:'exam-roster',id:'e',includePrintStatus:true};
 const first=await dispatch(db,null,printRequest,secretaria);
 const [key,binding]=[...db.data].find(([key])=>key.startsWith('se7ExamPrintBindings/'));
 db.data.set(key,{versionId:binding.versionId,revision:binding.revision});
 assert.equal((await dispatch(db,null,rosterRequest,secretaria)).students[0].issued,true);
 await assert.rejects(dispatch(db,null,{...printRequest,newVersion:true},secretaria),{status:403});
 await assert.rejects(dispatch(db,null,approve,secretaria),{status:403});
 await dispatch(db,null,approve,master);
 await dispatch(db,null,approve,master);
 assert.equal([...db.data.keys()].filter(key=>key.includes('/reprintApprovals/')).length,1);
 assert.equal((await dispatch(db,null,rosterRequest,secretaria)).students[0].reprintAllowed,true);
 const reprint=await dispatch(db,null,printRequest,secretaria);
 assert.equal(reprint.version.token,first.version.token);
 assert.equal((await dispatch(db,null,rosterRequest,secretaria)).students[0].reprintAllowed,false);
 await assert.rejects(dispatch(db,null,printRequest,secretaria),{status:403});
});

test('releitura substitui imagem e resultado do portal sem duplicar cartão',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});
 const db=fixture(),u={role:'master',uid:'m'},owner={role:'aluno',studentId:'s'};
 const {version}=await printVersion(db,{examId:'e',studentId:'s'},u);
 const v=db.data.get('se7ExamVersions/'+version.id);
 const qr='SE7:EXAM:1:'+version.token+':CARD',oldImage='data:image/jpeg;base64,YQ==',newImage='data:image/jpeg;base64,Yg==';
 const marks=v.questions.map(()=>({type:'blank'})),review=Object.fromEntries(marks.map((m,i)=>[i,m]));
 const first=await stageScan(db,{qr,image:oldImage,answers:marks},u);
 await commitScan(db,{planId:first.planId,review,confirmRead:true,activityGrades:{socorros:4}},u);
 const next=await stageScan(db,{qr,image:newImage,answers:marks},u);
 const corrected=Object.fromEntries(v.questions.map((q,i)=>[i,{type:'single',choice:q.correct}]));
 await commitScan(db,{planId:next.planId,review:corrected,confirmRead:true,reviseExisting:true,replaceGrades:true,reason:'Conferência física',activityGrades:{}},u);
 assert.equal((await resultDetail(db,{id:version.id},owner)).image,newImage);
 assert.equal((await results(db,owner)).results.length,1);
 assert.equal(db.data.get('students/s').grades.socorros.final,'9');
 const audit=[...db.data.entries()].find(([key])=>key.startsWith('se7ExamCorrectionAudit/'))?.[1];
 assert.equal(db.data.get('se7ExamCorrectionAuditImages/'+audit.previousImageId).image,oldImage);
});

test('revisão da foto salva corrige a marcação, mantém a atividade e a imagem e registra auditoria',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});
 const db=fixture(),master={role:'master',uid:'m'},secretaria={role:'secretaria',uid:'sec',profile:{poloId:'p'}};
 const owner={role:'aluno',studentId:'s'};
 const {version}=await printVersion(db,{examId:'e',studentId:'s'},master);
 const stored=db.data.get('se7ExamVersions/'+version.id);
 const image='data:image/jpeg;base64,YQ==',qr='SE7:EXAM:1:'+version.token+':CARD';
 const first=await stageScan(db,{qr,image,answers:stored.questions.map((_,i)=>i===0?{type:'unclear'}:{type:'blank'})},secretaria);
 await commitScan(db,{planId:first.planId,confirmRead:true,activityGrades:{socorros:4},
  review:{0:{type:'single',choice:(stored.questions[0].correct+1)%5},1:{type:'blank'}}},secretaria);
 const closedAt=db.data.get('se7Exams/e').closedAt;
 assert.ok(closedAt);
 const before=await resultDetail(db,{id:version.id},owner);
 assert.equal(before.questions,null);
 assert.equal(before.markedAnswers[0].subjectName,'Primeiros Socorros');
 assert.equal(before.markedAnswers[0].manual,true);
 assert.equal(before.markedAnswers[0].choice,(stored.questions[0].correct+1)%5);
 const request={action:'exam-scan-saved',id:version.id};
 await assert.rejects(dispatch(db,null,request,owner),{status:403});
 await assert.rejects(dispatch(db,null,request,{...secretaria,profile:{poloId:'outro'}}),{status:403});
 const plan=await dispatch(db,null,request,secretaria);
 assert.equal(plan.image,image);
 const payload={planId:plan.planId,review:{0:{type:'single',choice:stored.questions[0].correct}},confirmRead:true,replaceGrades:true,reason:'Conferência da foto original'};
 await assert.rejects(commitScan(db,payload,secretaria),{status:409});
 await commitScan(db,{...payload,reviseExisting:true},secretaria);
 assert.equal(db.data.get('se7Exams/e').closedAt,closedAt);
 const after=await resultDetail(db,{id:version.id},owner);
 assert.equal(after.image,image);
 assert.equal(after.markedAnswers[0].choice,stored.questions[0].correct);
 assert.equal(after.markedAnswers[1].type,'blank');
 assert.equal(after.markedAnswers[0].manual,true);
 assert.equal(db.data.get('students/s').grades.socorros.final,'6.5');
 const audit=[...db.data.entries()].find(([path])=>path.startsWith('se7ExamCorrectionAudit/'))[1];
 assert.equal(audit.reason,payload.reason);
 assert.equal(audit.previous.answers[0].choice,before.markedAnswers[0].choice);
});

test('simulado corrigido é finalizado automaticamente e bloqueia a edição mesmo com catálogo antigo',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-28T12:00:00Z')});
 const db=fixture(),u={role:'master',uid:'m'};
 const original={...exam,teacherId:'t'};
 db.data.set('se7Exams/e',original);
 db.data.set('teachers/t',{fullname:'Docente',courseId:'c',poloIds:['p']});
 db.data.set('polos/p',{name:'Colares'});
 db.data.set('classes/g',{name:'ENF-001',courseId:'c',poloId:'p'});
 db.data.set('courses/c',{name:'Técnico em Enfermagem',subjects:[
  {id:'sus',name:'Legislação do SUS'},{id:'socorros',name:'Primeiros Socorros'}
 ]});
 db.data.set('academicCalendars/sim',{classId:'g',courseId:'c',eventType:'simulation',semestre:'2026/2',dates:[exam.eventDate]});
 db.data.set('students/s2',{...student,id:'s2'});
 db.data.set('students/transferido',{...student,status:'Transferido'});
 const getState=async()=>(await dispatch(db,null,{action:'exam-catalog'},u)).exams[0];
 const correction={examId:exam.id,eventDate:exam.eventDate,confirmedReadAt:'2026-12-20T12:00:00Z'};
 assert.equal((await getState()).closedAt,undefined);
 db.data.set('se7ExamResults/r1',{...correction,studentId:'s'});
 db.data.set('se7ExamResults/r2',{...correction,studentId:'s2',confirmedReadAt:null});
 assert.equal((await getState()).closedAt,undefined);
 db.data.set('se7ExamResults/r2',{...correction,studentId:'s2',eventDate:'2026-12-18'});
 assert.equal((await getState()).closedAt,undefined);
 db.data.set('se7ExamResults/r2',{...correction,studentId:'s2'});
 await assert.rejects(dispatch(db,null,{...original,action:'exam-save'},u),
  error=>error.status===409&&/Avaliação finalizada/.test(error.message));
 const closed=await getState();
 assert.ok(closed.closedAt);
 assert.equal(closed.revision,original.revision);
 db.data.set('students/s3',{...student,id:'s3'});
 assert.equal((await getState()).closedAt,closed.closedAt);
 await assert.rejects(dispatch(db,null,{...original,action:'exam-save'},u),
  error=>error.status===409&&/Avaliação finalizada/.test(error.message));
});

test('versão do simulado registra docentes da disciplina, turma, polo e semestre da prova',async t=>{
 t.mock.timers.enable({apis:['Date'],now:new Date('2026-12-19T11:00:00Z')});
 const db=fixture(),master={role:'master',uid:'m'};
 const lesson=db.data.get('academicCalendars/l1');
 Object.assign(lesson,{teacherId:'doc1',teacherName:'Docente da turma'});
 const otherEvents=[
  {classId:'outra-turma'},{poloId:'outro-polo'},{courseId:'outro-curso'},
  {semestre:'2026/1'},{eventType:'exam'},{subject:'Libras'}
 ];
 for(const [i,overrides] of otherEvents.entries()){
  db.data.set('academicCalendars/other'+i,{...lesson,teacherId:'outro'+i,teacherName:'Outro docente',...overrides});
 }
 const {version}=await printVersion(db,{examId:'e',studentId:'s'},master);
 assert.ok(version.questions.length>0);
 for(const q of version.questions)assert.deepEqual(q.teacherNames,['Docente da turma']);
 lesson.teacherName='Nome alterado no calendário';
 const reprint=await printVersion(db,{examId:'e',studentId:'s'},master);
 assert.equal(reprint.version.id,version.id);
 assert.deepEqual(reprint.version.questions[0].teacherNames,['Docente da turma']);
});
