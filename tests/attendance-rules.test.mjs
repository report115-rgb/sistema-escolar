import test from 'node:test';import assert from 'node:assert/strict';import {attendanceRule,gradeAttendanceOutcome} from '../assets/se7-attendance-rules.js';
const dates=['2026-10-01','2026-10-08','2026-10-15','2026-10-22'];const c=n=>[{courseId:'c',classId:'g',semestre:'2026/2',subject:'Anatomia',dates:dates.slice(0,n),eventType:'lesson'}],s=records=>({courseId:'c',classId:'g',enrollmentDate:'2026-09-01',attendance:Object.fromEntries(records.map((r,i)=>[dates[i],r]))});
test('50% de faltas comuns, justificadas ou somadas; registros ausentes não viram faltas',()=>{for(const records of [[{status:'Falta'},{status:'Falta'}],[{status:'Falta',justified:true},{status:'Falta',justified:true}],[{status:'Falta'},{status:'Falta',justified:true}]])assert(attendanceRule(s(records),'Anatomia',c(4)).failed);assert(!attendanceRule(s([{status:'Falta'}]),'Anatomia',c(4)).failed);assert(!attendanceRule(s([]),'Anatomia',c(4)).failed);assert(attendanceRule(s([{status:'Falta'},{status:'Falta'}]),'Anatomia',c(3)).failed);});
test('duas aulas: uma justificada e uma presença não reprovam; uma comum reprova; duas justificadas reprovam',()=>{assert(!attendanceRule(s([{status:'Falta',justified:true},{status:'Presente'}]),'Anatomia',c(2)).failed);assert(attendanceRule(s([{status:'Falta'},{status:'Presente'}]),'Anatomia',c(2)).failed);assert(attendanceRule(s([{status:'Falta',justified:true},{status:'Falta',justified:true}]),'Anatomia',c(2)).failed);});
test('datas originais, semestre, deduplicação e ingresso preservados',()=>{const student=s([{status:'Falta'},{status:'Falta'}]);const ev=c(4);ev[0].realizations={[dates[0]]:{actualDate:'2026-11-30'}};assert.equal(attendanceRule(student,'Anatomia',[...ev,...ev]).total,4);assert(attendanceRule(student,'Anatomia',ev).failed);assert(!attendanceRule({...student,enrollmentDate:'2026-10-16'},'Anatomia',ev).failed);assert(!attendanceRule(student,'Anatomia',ev,{semester:'2027/1'}).failed);});

test('nota e pendência são independentes quando a direção autorizou o cartão',()=>{
 const student=s([{status:'Falta'},{status:'Falta'}]);
 const grade={examVersionId:'versao'};
 const authorized={semester:'2026/2',versionId:'versao'};
 assert.equal(gradeAttendanceOutcome(student,'Anatomia',c(4),grade,authorized,7).label,'Aprovado com pendência');
 assert.equal(gradeAttendanceOutcome(student,'Anatomia',c(4),grade,authorized,6.99).label,'Reprovado por nota');
 assert.equal(gradeAttendanceOutcome(student,'Anatomia',c(4),grade,authorized,null).label,'Nota final pendente');
 assert.equal(gradeAttendanceOutcome(student,'Anatomia',c(4),grade,null,8).label,'Reprovado por falta');
 assert.equal(gradeAttendanceOutcome(student,'Anatomia',c(4),grade,null,8,true).label,
  'Frequência abaixo do mínimo · autorização em conferência');
 assert.equal(gradeAttendanceOutcome(s([{status:'Presente'}]),'Anatomia',c(4),grade,authorized,8).label,'Aprovado');
});
