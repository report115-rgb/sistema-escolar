import {planEntry} from './se7-ingress-policy.js';
const norm=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().toLowerCase(),sem=s=>String(s||'').replace('.','/');
export function attendanceRule(student,subject,calendars,{semester=''}={}){
 const events=calendars.filter(e=>e.classId===student.classId&&(!e.courseId||e.courseId===student.courseId)&&(!e.poloId||!student.poloId||e.poloId===student.poloId));
 const holidays=new Set(events.filter(e=>e.eventType==='holiday').flatMap(e=>e.dates||[]));
 const lessons=events.filter(e=>e.countsForAttendance!==false&&!['holiday','exam','simulation','inaugural'].includes(e.eventType)&&norm(e.subject)===norm(subject)&&(!semester||sem(e.semestre||e.semester)===sem(semester)));
 const groups=new Map();for(const e of lessons){const k=sem(e.semestre||e.semester);if(!groups.has(k))groups.set(k,new Set());for(const d of e.dates||[])if(!holidays.has(d))groups.get(k).add(d);}
 const plan=student.enrollmentDate?planEntry({courseId:student.courseId,classId:student.classId,enrollmentDate:student.enrollmentDate,calendars:events.map(e=>({...e,semestre:sem(e.semestre||e.semester)}))}):null;
 const results=[];for(const [semester,dates]of groups){let ordinary=0,justified=0,present=0;for(const date of dates){if(student.enrollmentDate&&!(plan.planned||[]).some(g=>norm(g.subject)===norm(subject)&&sem(g.semester)===semester&&date>=(g.entryDate||g.firstDate)&&g.dates.includes(date)))continue;const record=student.attendance?.[date];if(!record)continue;const status=norm(typeof record==='string'?record:record.status);if(record.subject&&norm(record.subject)!==norm(subject))continue;if(['presente','present'].includes(status))present++;if(['falta','ausente','absent','falta justificada'].includes(status)){if(record.justified===true||status==='falta justificada')justified++;else ordinary++;}}
  const total=dates.size,absent=ordinary+justified;const failed=total===2?(ordinary>=1||justified>=2):total>0&&absent*2>=total;results.push({semester,total,ordinary,justified,present,absent,failed,percent:total?100*absent/total:0});
 }
 const worst=results.find(r=>r.failed)||results.at(-1)||{total:0,ordinary:0,justified:0,present:0,absent:0,failed:false,percent:0};return {...worst,status:worst.failed?'Reprovado por falta':'',periods:results};
}
export function failureMap(student,calendars){const names=[...new Set(calendars.filter(e=>e.classId===student.classId).map(e=>e.subject).filter(Boolean))],out={};for(const name of names){const r=attendanceRule(student,name,calendars);if(r.failed)out[name]=r;}return out;}

export function gradeAttendanceOutcome(student,subject,calendars,grade,authorization,final,checking=false){
 const authorized=authorization&&authorization.versionId===grade?.examVersionId;
 const frequency=attendanceRule(student,subject,calendars,authorized?{semester:authorization.semester}:undefined);
 if(final!==null&&final<7)return {label:'Reprovado por nota',tone:'danger',frequency:frequency.failed?frequency:null};
 if(!frequency.failed)return final!==null?{label:'Aprovado',tone:'success'}:null;
 if(authorized){
  return {label:final===null?'Nota final pendente':'Aprovado com pendência',tone:'pending',frequency};
 }
 if(checking&&grade?.examVersionId)return {label:'Frequência abaixo do mínimo · autorização em conferência',tone:'pending',frequency};
 return {label:'Reprovado por falta',tone:'danger',frequency};
}

function gradeFinalValue(grade){
 const numeric=window.SE7GradeFormat.numeric;
 const final=numeric(grade?.final),exam=numeric(grade?.avaliacao),activity=numeric(grade?.atividade);
 return final??(exam!==null&&activity!==null?Math.round((exam+activity)*100)/100:null);
}

function gradeEntry(student,subject){
 if(Object.hasOwn(student.grades||{},subject.id))return [subject.id,student.grades[subject.id]];
 return [subject.name,student.grades?.[subject.name]];
}

async function loadGradeAuthorizations(student,subjects,calendars){
 if(!subjects.some(sub=>gradeEntry(student,sub)[1]?.examVersionId&&attendanceRule(student,sub.name,calendars).failed))return {};
 try{return (await SE7.api('exam-grade-authorizations',{studentId:student.id})).authorizations||{};}
 catch{return null;}
}

let portalOutcomeRequest=0;
async function applyPortal(student,course,calendars){
 const request=++portalOutcomeRequest;
 const subjects=course?.subjects||[];
 const authorizations=await loadGradeAuthorizations(student,subjects,calendars);
 if(request!==portalOutcomeRequest)return;
 for(const sub of subjects){
  const node=document.querySelector('[data-attendance-subject="'+String(sub.id).replace(/["\\]/g,'')+'"]');
  if(!node)continue;
  node.querySelector('[data-attendance-outcome]')?.remove();
  const [id,grade]=gradeEntry(student,sub);
  const final=gradeFinalValue(grade);
  const useOutcome=grade?.examVersionId||
   /t[eé]cnico/i.test(course.nivel||'')||/\bt[eé]cnic[oa]\b/i.test(course.name||'');
  const outcome=gradeAttendanceOutcome(student,sub.name,calendars,grade,authorizations?.[id],useOutcome?final:null,authorizations===null);
  if(!outcome)continue;
  const panel=document.createElement('div');
  panel.dataset.attendanceOutcome='1';
  panel.className='space-y-1 border-t border-slate-100 dark:border-slate-800 pt-2';
  const label=document.createElement('p');
  label.className='font-bold text-xs '+(outcome.tone==='success'?'text-emerald-700 dark:text-emerald-300':
   outcome.tone==='pending'?'text-amber-700 dark:text-amber-300':'text-red-700 dark:text-red-300');
  label.textContent=outcome.label;
  panel.append(label);
  if(outcome.frequency){
   const reason=document.createElement('p');
   reason.className='text-xs text-slate-600 dark:text-slate-300';
   const {absent,total}=outcome.frequency;
   reason.textContent='Pendência: faltas ('+absent+'/'+total+' aulas).';
   panel.append(reason);
  }
  node.append(panel);
 }
}
if(typeof window!=='undefined')window.SE7AttendanceRules={attendanceRule,failureMap,gradeAttendanceOutcome,gradeFinalValue,loadGradeAuthorizations,applyPortal};
