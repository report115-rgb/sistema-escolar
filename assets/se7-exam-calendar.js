const normal=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
export const calendarSemester=value=>{const s=String(value||'').trim().replace('.','/');return /^\d{4}\/[12]$/.test(s)?s:'';};
export function matchesSubject(event,subject){if(!subject)return false;return event.subjectId?String(event.subjectId)===String(subject.id):normal(event.subject)===normal(subject.name);}
export function subjectTeachers(events, exam, subject) {
 const semester = calendarSemester(exam.semester);
 if (!semester || !exam.classId || !exam.courseId || !exam.poloId) return [];
 const names = new Map();
 for (const event of events) {
  if (event.eventType && event.eventType !== 'lesson') continue;
  if (event.classId !== exam.classId || event.courseId !== exam.courseId ||
      event.poloId !== exam.poloId || calendarSemester(event.semestre || event.semester) !== semester ||
      !matchesSubject(event, subject)) continue;
  const name = typeof event.teacherName === 'string' ? event.teacherName.trim() : '';
  if (name && event.teacherId) names.set(event.teacherId, name);
 }
 return [...names.values()].sort((a, b) => a.localeCompare(b, 'pt-BR'));
}
export function assessmentEvents(events,{classId,courseId,kind,subject,semester=''}){
 return events.filter(ev=>ev.classId===classId&&(!courseId||ev.courseId===courseId)&&(!semester||calendarSemester(ev.semestre||ev.semester)===calendarSemester(semester))&&(kind==='simulation'?(ev.eventType==='simulation'||(!ev.eventType||ev.eventType==='lesson')&&/^simulado.*(avaliativo|final)/.test(normal(ev.subject))):ev.eventType==='exam'&&matchesSubject(ev,subject))).sort((a,b)=>String(a.dates?.slice().sort()[0]||'').localeCompare(String(b.dates?.slice().sort()[0]||''))||String(a.id||'').localeCompare(String(b.id||'')));
}
export function semesterOptions(events,{classId,courseId,subject=null}){return [...new Set(events.filter(ev=>ev.classId===classId&&(!courseId||ev.courseId===courseId)&&(!subject||matchesSubject(ev,subject))).map(ev=>calendarSemester(ev.semestre||ev.semester)).filter(Boolean))].sort();}
export function semesterSubjects(subjects,events,{classId,courseId,semester}){const rows=events.filter(ev=>ev.classId===classId&&ev.courseId===courseId&&calendarSemester(ev.semestre||ev.semester)===calendarSemester(semester));const found=subjects.filter(s=>rows.some(ev=>matchesSubject(ev,s)));return found.length?found:subjects;}
export function assessmentDate(event,preferred=''){const dates=[...new Set((event?.dates||[]).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();return {dates,value:dates.includes(preferred)?preferred:dates.length===1?dates[0]:''};}
function questionIssues(question) {
 const issues=[];
 if(typeof question.text!=='string'||!question.text.trim())issues.push('enunciado ausente');
 else if(question.text.trim().length>4000)issues.push('enunciado acima de 4.000 caracteres');
 for(const [index,letter] of ['A','B','C','D','E'].entries()){
  const option=Array.isArray(question.options)?question.options[index]:undefined;
  if(typeof option!=='string'||!option.trim())issues.push('alternativa '+letter+' ausente');
  else if(option.trim().length>1500)issues.push('alternativa '+letter+' acima de 1.500 caracteres');
 }
 if(Array.isArray(question.options)&&question.options.length>5)issues.push('há mais de cinco alternativas');
 if(!Number.isInteger(question.correct)||question.correct<0||question.correct>4)issues.push('gabarito não selecionado');
 return issues;
}
export function completeQuestion(question) {
 return questionIssues(question).length===0;
}
export function simulationReadiness(exam, subjects, events) {
 const params={classId:exam.classId,courseId:exam.courseId,kind:'simulation',semester:exam.semester};
 const required=semesterSubjects(subjects,events,params);
 const questions=exam.questions||[];
 const pending=required.flatMap(subject=>{
  const rows=questions.filter(q=>String(q.subjectId)===String(subject.id));
  const details=rows.flatMap((row,index)=>{
   const issues=questionIssues(row);
   return issues.length ? ['Questão '+(index+1)+': '+issues.join(', ')] : [];
  });
  if(rows.length<5)details.unshift('Falta cadastrar '+(5-rows.length)+' de 5 questões');
  if(rows.length>5)details.unshift(rows.length+' questões cadastradas. O simulado exige 5 por disciplina');
  return details.length ? [{subject:subject.name,details}] : [];
 });
 const ids=new Set(required.map(subject=>String(subject.id)));
 const matching=assessmentEvents(events,params);
 const event=matching.find(item=>item.id===exam.eventId)||(!exam.eventId&&matching.length===1?matching[0]:null);
 const date=assessmentDate(event,exam.eventDate);
 const validDate=date.value&&(!exam.eventDate||date.value===exam.eventDate)&&
  new Date(date.value+'T12:00:00Z').toJSON()?.slice(0,10)===date.value;
 const reasons=[];
 if(!required.length)reasons.push('Confira as disciplinas do curso no calendário.');

 if(questions.some(q=>!ids.has(String(q.subjectId))))reasons.push('Há questões de disciplinas fora deste semestre.');
 if(questions.length>35)reasons.push('O cartão aceita até 35 questões.');
 if(!calendarSemester(exam.semester)||!event||!validDate)reasons.push('Confira o evento e a data do simulado no calendário.');
 return {ready:reasons.length===0&&pending.length===0,reasons,pending,eventId:event?.id||'',eventDate:validDate?date.value:''};
}
export function examPrintWindow(exam) {
 const {eventDate,kind,courseName,semester}=exam;
 if(!/^\d{4}-\d{2}-\d{2}$/.test(eventDate||''))return null;
 const startDay=new Date(eventDate+'T12:00:00Z');
 if(startDay.toJSON()?.slice(0,10)!==eventDate)return null;
 const course=normal(courseName);
 const earlyNursingSimulation=eventDate==='2026-12-19'&&kind==='simulation'&&
  calendarSemester(semester)==='2026/2'&&/\btecnico\b/.test(course)&&/\benfermagem\b/.test(course);
 startDay.setUTCDate(startDay.getUTCDate()-(earlyNursingSimulation?4:2));
 return {
  start:Date.parse(startDay.toISOString().slice(0,10)+'T08:00:00-03:00'),
  end:Date.parse(eventDate+'T09:00:00-03:00')
 };
}
export function activityCalendar(events,group,course){
 const lessons=events.filter(event=>event.classId===group.id&&
  (!event.courseId||event.courseId===course.id)&&(!event.poloId||event.poloId===group.poloId)&&
  (!event.eventType||event.eventType==='lesson')&&calendarSemester(event.semestre||event.semester));
 const bySemester=new Map();
 for(const lesson of lessons){
  const subject=(course.subjects||[]).find(item=>matchesSubject(lesson,item));
  if(!subject)continue;
  const semester=calendarSemester(lesson.semestre||lesson.semester);
  if(!bySemester.has(semester))bySemester.set(semester,new Map());
  bySemester.get(semester).set(String(subject.id),subject);
 }
 return new Map([...bySemester].sort(([a],[b])=>b.localeCompare(a)));
}
if(typeof window!=='undefined')window.SE7ExamCalendar={calendarSemester,matchesSubject,subjectTeachers,assessmentEvents,semesterOptions,semesterSubjects,assessmentDate,completeQuestion,simulationReadiness,examPrintWindow,activityCalendar};
