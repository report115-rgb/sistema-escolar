import {validId} from './security.mjs';
import {assertStudent} from './polos.mjs';

const localDay=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'});
const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const dateOnly=value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value))?value:'';
function timestamp(value){
 const millis=typeof value==='string'?Date.parse(value):value?.toMillis?.();
 return Number.isFinite(millis)?new Date(millis).toISOString():'';
}

export function attendanceRegister(records,calendars){
 const rows=new Map();
 const lessonsByDate=new Map();
 const subjectKey=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase();
 for(const event of calendars){
  if(event.eventType&&event.eventType!=='lesson'||typeof event.subject!=='string'||!event.subject.trim())continue;
  for(const date of event.dates||[]){
   if(!lessonsByDate.has(date))lessonsByDate.set(date,[]);
   lessonsByDate.get(date).push(event);
  }
 }
 for(const record of records){
  const originalDate=dateOnly(record.date||record.data);
  if(!originalDate||record.proofId||record.action==='analise_coordenacao')continue;
  const recorded=[record.emailSubject,record.subject,record.subjectName]
   .find(value=>typeof value==='string'&&value.trim()&&subjectKey(value)!=='disciplina nao informada')?.trim();
  const lessons=lessonsByDate.get(originalDate)||[];
  const event=recorded
   ? lessons.find(item=>subjectKey(item.subject)===subjectKey(recorded))
   : lessons.length===1?lessons[0]:undefined;
  const subject=event?.subject||recorded||'Disciplina não informada';
  const key=JSON.stringify([originalDate,subject]);
  const at=timestamp(record.timestamp||record.updatedAt);
  const existing=rows.get(key);
  if(existing&&existing.at>at)continue;
  const moved=event?.realizations?.[originalDate];
  rows.set(key,{originalDate,actualDate:dateOnly(moved?.actualDate)||originalDate,subject,
   teacher:record.teacherName||'',at,reason:moved?.detail||moved?.reason||''});
 }
 return [...rows.values()].sort((a,b)=>b.originalDate.localeCompare(a.originalDate)||a.subject.localeCompare(b.subject,'pt-BR'));
}

export async function academicRegister(db,b,u){
 if(!['master','secretaria'].includes(u.role))fail(403,'Acesso restrito à equipe acadêmica.');
 const classId=validId(b.classId),poloId=validId(b.poloId);
 assertStudent(u,{poloId});
 const group=await db.collection('classes').doc(classId).get();
 if(!group.exists||group.data().poloId!==poloId)fail(404,'Selecione uma turma deste polo.');
 const byClass=name=>db.collection(name).where('classId','==',classId);
 const scoped=snapshot=>snapshot.docs.map(doc=>doc.data()).filter(row=>row.poloId===poloId||u.role==='master'&&!row.poloId);
 if(b.kind==='attendance'){
  const [records,calendars]=await Promise.all([byClass('attendanceRecords').get(),byClass('academicCalendars').get()]);
  return {rows:attendanceRegister(scoped(records),scoped(calendars))};
 }
 if(b.kind!=='grades')fail(400,'Escolha um tipo de registro válido.');
 const [course,versions,manual,students]=await Promise.all([
  db.collection('courses').doc(validId(group.data().courseId)).get(),
  byClass('se7ExamVersions').get(),
  byClass('se7AcademicChanges').get(),
  byClass('students').get()
 ]);
 const subjects=new Map((course.data()?.subjects||[]).map(row=>[String(row.id),row.name]));
 const history=new Map();
 const push=(subjectId,subject,at,source,teacher)=>{
  at=timestamp(at);
  if(!at)return;
  const key=JSON.stringify([subjectId,source,localDay.format(new Date(at))]);
  if(history.get(key)?.at>=at)return;
  history.set(key,{subject:subject||subjects.get(subjectId)||'Disciplina não identificada',at,source,teacher:teacher||''});
 };
 function recordManual(change){
  if(change.type==='nota')push(String(change.subjectId),change.subjectName,change.createdAt,'Lançamento manual',change.teacherName);
 }
 for(const row of scoped(manual))recordManual(row);
 const enrolled=students.docs.filter(doc=>doc.data().poloId===poloId);
 const studentIds=enrolled.map(doc=>doc.id);
 const gradeSummary=new Map();
 for(const doc of enrolled){
  const student=doc.data();
  if(student.courseId&&student.courseId!==group.data().courseId)continue;
  for(const [id,grade] of Object.entries(student.grades||{})){
   if(!subjects.has(id)||!['atividade','avaliacao','final'].some(key=>{
    const value=grade?.[key];
    return (typeof value==='string'||typeof value==='number')&&/^\d+(?:[.,]\d+)?$/.test(String(value).trim());
   }))continue;
   const summary=gradeSummary.get(id)||{subject:subjects.get(id),count:0,at:'',teachers:new Set()};
   summary.count++;
   const at=[timestamp(grade.updatedAt),timestamp(grade.examCorrectedAt)].sort().at(-1);
   if(at>summary.at)summary.at=at;
   if(grade.teacherName)summary.teachers.add(grade.teacherName);
   gradeSummary.set(id,summary);
  }
 }
 for(let i=0;i<studentIds.length;i+=30){
  const old=await db.collection('se7AcademicChanges').where('studentId','in',studentIds.slice(i,i+30)).get();
  for(const doc of old.docs){
   const row=doc.data();
   if(!row.classId&&!row.poloId&&subjects.has(String(row.subjectId)))recordManual(row);
  }
 }
 const inPolo=versions.docs.filter(doc=>doc.data().poloId===poloId);
 for(let i=0;i<inPolo.length;i+=100){
  const batch=inPolo.slice(i,i+100);
  const results=await db.getAll(...batch.map(doc=>db.collection('se7ExamResults').doc(doc.id)));
  for(const [index,result] of results.entries()){
   if(!result.exists)continue;
   const row=result.data(),version=batch[index].data();
   if(row.poloId!==poloId||row.versionId!==batch[index].id)continue;
   for(const [id,score] of Object.entries(row.scores||{})){
    const question=version.questions?.find(item=>String(item.subjectId)===id);
    push(id,score?.name||question?.subjectName,row.correctedAt,'Correção de avaliação',row.teacherName);
   }
  }
 }
 const savedGrades=[...gradeSummary.values()].map(({teachers,...row})=>({
  ...row,teacher:[...teachers].sort((a,b)=>a.localeCompare(b,'pt-BR')).join(', ')
 })).sort((a,b)=>a.subject.localeCompare(b.subject,'pt-BR'));
 return {savedGrades,rows:[...history.values()].sort((a,b)=>b.at.localeCompare(a.at)||a.subject.localeCompare(b.subject,'pt-BR'))};
}
