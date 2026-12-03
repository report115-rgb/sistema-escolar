import test from 'node:test';
import assert from 'node:assert/strict';
import {academicRegister,attendanceRegister} from '../server/academic-registers.mjs';
import {financeFixture,masterUser,financeUser} from './finance-fixture.mjs';

const selection={classId:'t',poloId:'p'};
const secretary={role:'secretaria',profile:{poloId:'p'}};
const other={role:'secretaria',profile:{poloId:'q'}};

test('registro de frequência consolida a chamada e exibe a data original e a remarcação',async()=>{
 const db=financeFixture();
 db.data.set('classes/t',{courseId:'c',poloId:'p'});
 db.data.set('academicCalendars/c1',{classId:'t',poloId:'p',subject:'Anatomia',dates:['2026-11-28'],
  realizations:{'2026-11-28':{actualDate:'2026-12-01',reason:'Ajuste da programação'}}});
 for(const [id,at] of [['old','2026-12-01'],['new','2026-12-02']]){
  db.data.set('attendanceRecords/'+id,{...selection,date:'2026-11-28',emailSubject:'Anatomia',timestamp:at,teacherName:'Professor A',frequencias:[{studentName:'Privado'}]});
 }
 db.data.set('attendanceRecords/proof',{...selection,date:'2026-11-28',proofId:'proof',timestamp:'2026-12-03'});
 db.data.set('attendanceRecords/other',{...selection,poloId:'q',date:'2026-11-28',emailSubject:'Outro polo'});
 const {rows}=await academicRegister(db,{...selection,kind:'attendance'},secretary);
 assert.deepEqual(rows,[{originalDate:'2026-11-28',actualDate:'2026-12-01',subject:'Anatomia',at:'2026-12-02T00:00:00.000Z',teacher:'Professor A',reason:'Ajuste da programação'}]);
 await assert.rejects(academicRegister(db,{...selection,kind:'attendance'},other),{status:403});
 await assert.rejects(academicRegister(db,{...selection,kind:'attendance'},financeUser),{status:403});
});

test('registro de notas reúne correções por disciplina e dia sem expor notas ou nomes de alunos',async()=>{
 const db=financeFixture();
 db.getAll=(...refs)=>Promise.all(refs.map(ref=>ref.get()));
 db.data.set('classes/t',{courseId:'c',poloId:'p'});
 db.data.get('courses/c').subjects=[{id:'ana',name:'Anatomia'}];
 db.data.set('se7AcademicChanges/manual',{...selection,type:'nota',subjectId:'ana',createdAt:'2026-11-30T10:00:00Z',current:[{value:10}]});
 for(const [id,at] of [['v1','2026-12-01T12:00:00Z'],['v2','2026-12-01T12:30:00Z']]){
  db.data.set('se7ExamVersions/'+id,{...selection,questions:[{subjectId:'ana',subjectName:'Anatomia'}]});
  db.data.set('se7ExamResults/'+id,{poloId:'p',versionId:id,teacherName:'Professor A',correctedAt:at,scores:{ana:{grade:10}}});
 }
 db.data.set('se7ExamVersions/v3',{...selection,poloId:'q'});
 db.data.set('se7ExamResults/v3',{poloId:'q',versionId:'v3',correctedAt:'2026-12-02',scores:{ana:{grade:10}}});
 const {rows}=await academicRegister(db,{...selection,kind:'grades'},masterUser);
 assert.deepEqual(rows,[
  {subject:'Anatomia',at:'2026-12-01T12:30:00.000Z',source:'Correção de avaliação',teacher:'Professor A'},
  {subject:'Anatomia',at:'2026-11-30T10:00:00.000Z',source:'Lançamento manual',teacher:''}
 ]);
});

test('frequência antiga recupera a disciplina quando há uma única aula no calendário',()=>{
 const date='2026-11-28',otherDate='2026-11-29';
 const rows=attendanceRegister([{date,emailSubject:'Disciplina não informada'},{date:otherDate}],[
  {subject:'Anatomia',eventType:'lesson',dates:[date,otherDate],realizations:{[date]:{actualDate:'2026-12-01'}}},
  {subject:'Feriado',eventType:'holiday',dates:[date]},
  {subject:'Enfermagem',eventType:'lesson',dates:[otherDate]},
 ]);
 assert.equal(rows[1].subject,'Anatomia');
 assert.equal(rows[1].actualDate,'2026-12-01');
 assert.equal(rows[0].subject,'Disciplina não informada');
});

test('notas antigas das fichas aparecem por disciplina mesmo sem histórico', async()=>{
 const db=financeFixture();
 db.data.set('classes/t',{courseId:'c',poloId:'p'});
 db.data.get('courses/c').subjects=[{id:'ana',name:'Anatomia'}];
 db.data.set('students/one',{...selection,courseId:'c',grades:{ana:{atividade:'0',teacherName:'Docente A'}}});
 db.data.set('students/two',{...selection,courseId:'c',grades:{ana:{atividade:'8,5',final:'9'}}});
 db.data.set('students/blank',{...selection,courseId:'c',grades:{ana:{final:''}}});
 db.data.set('students/other',{...selection,poloId:'q',grades:{ana:{final:10}}});
 assert.deepEqual(await academicRegister(db,{...selection,kind:'grades'},secretary),{
  rows:[],savedGrades:[{subject:'Anatomia',count:2,at:'',teacher:'Docente A'}],
 });
});
