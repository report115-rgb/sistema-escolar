const normal=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').trim().replace(/\s+/g,' ').toLowerCase();
export const calendarSemester=value=>{const s=String(value||'').trim().replace('.','/');return /^\d{4}\/[12]$/.test(s)?s:'';};
export function matchesSubject(event,subject){if(!subject)return false;return event.subjectId?String(event.subjectId)===String(subject.id):normal(event.subject)===normal(subject.name);}
export function assessmentEvents(events,{classId,courseId,kind,subject,semester=''}){
 return events.filter(ev=>ev.classId===classId&&(!courseId||ev.courseId===courseId)&&(!semester||calendarSemester(ev.semestre||ev.semester)===calendarSemester(semester))&&(kind==='simulation'?(ev.eventType==='simulation'||(!ev.eventType||ev.eventType==='lesson')&&/^simulado.*(avaliativo|final)/.test(normal(ev.subject))):ev.eventType==='exam'&&matchesSubject(ev,subject))).sort((a,b)=>String(a.dates?.slice().sort()[0]||'').localeCompare(String(b.dates?.slice().sort()[0]||''))||String(a.id||'').localeCompare(String(b.id||'')));
}
export function semesterOptions(events,{classId,courseId,subject=null}){return [...new Set(events.filter(ev=>ev.classId===classId&&(!courseId||ev.courseId===courseId)&&(!subject||matchesSubject(ev,subject))).map(ev=>calendarSemester(ev.semestre||ev.semester)).filter(Boolean))].sort();}
export function semesterSubjects(subjects,events,{classId,courseId,semester}){const rows=events.filter(ev=>ev.classId===classId&&ev.courseId===courseId&&calendarSemester(ev.semestre||ev.semester)===calendarSemester(semester));const found=subjects.filter(s=>rows.some(ev=>matchesSubject(ev,s)));return found.length?found:subjects;}
export function assessmentDate(event,preferred=''){const dates=[...new Set((event?.dates||[]).filter(d=>/^\d{4}-\d{2}-\d{2}$/.test(d)))].sort();return {dates,value:dates.includes(preferred)?preferred:dates.length===1?dates[0]:''};}
export function completeQuestion(q) {
 return typeof q.text==='string' && Boolean(q.text.trim()) && q.text.trim().length<=4000 &&
  Array.isArray(q.options) && q.options.length===5 &&
  q.options.every(option=>typeof option==='string' && Boolean(option.trim()) && option.trim().length<=1500) &&
  Number.isInteger(q.correct) && q.correct>=0 && q.correct<=4;
}
export function simulationReadiness(exam, subjects, events) {
 const params={classId:exam.classId,courseId:exam.courseId,kind:'simulation',semester:exam.semester};
 const required=semesterSubjects(subjects,events,params);
 const questions=exam.questions||[];
 const pending=required.flatMap(subject=>{
  const rows=questions.filter(q=>String(q.subjectId)===String(subject.id));
  const complete=rows.filter(completeQuestion).length;
  return rows.length===5&&complete===5 ? [] : [subject.name+' ('+complete+' de 5 completas'+(rows.length>5?', '+rows.length+' cadastradas':'')+')'];
 });
 const ids=new Set(required.map(subject=>String(subject.id)));
 const matching=assessmentEvents(events,params);
 const event=matching.find(item=>item.id===exam.eventId)||(!exam.eventId&&matching.length===1?matching[0]:null);
 const date=assessmentDate(event,exam.eventDate);
 const validDate=date.value&&(!exam.eventDate||date.value===exam.eventDate)&&
  new Date(date.value+'T12:00:00Z').toJSON()?.slice(0,10)===date.value;
 const reasons=[];
 if(!required.length)reasons.push('Confira as disciplinas do curso no calendário.');
 if(pending.length)reasons.push('Questões pendentes: '+pending.join('; ')+'.');
 if(questions.some(q=>!ids.has(String(q.subjectId))))reasons.push('Há questões de disciplinas fora deste semestre.');
 if(questions.length>35)reasons.push('O cartão aceita até 35 questões.');
 if(!calendarSemester(exam.semester)||!event||!validDate)reasons.push('Confira o evento e a data do simulado no calendário.');
 return {ready:reasons.length===0,reasons,eventId:event?.id||'',eventDate:validDate?date.value:''};
}
if(typeof window!=='undefined')window.SE7ExamCalendar={calendarSemester,matchesSubject,assessmentEvents,semesterOptions,semesterSubjects,assessmentDate,completeQuestion,simulationReadiness};
