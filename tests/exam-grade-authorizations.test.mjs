import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {gradeAttendanceAuthorizations} from '../server/exams.mjs';

test('consulta usa somente a autorização da prova corrigida do próprio aluno e também recupera autorizações históricas',async()=>{
 const student={classId:'turma',courseId:'curso',poloId:'polo',grades:{
  anatomy:{examVersionId:'printed',avaliacao:'5'},
  nursing:{examVersionId:'older',avaliacao:'4'},
  other:{examVersionId:'wrong',avaliacao:'5'},
  uncorrected:{examVersionId:'older'}
 }};
 const context={classId:'turma',courseId:'curso',poloId:'polo',studentId:'aluno',kind:'simulation',semester:'2026/2',eventDate:'2026-12-19'};
 const decisionId=createHash('sha256').update(JSON.stringify(['older-exam','aluno'])).digest('hex');
 const docs={
  'students/aluno':student,
  'se7ExamVersions/printed':{...context,examId:'printed-exam',attendanceAuthorizationIds:['anatomy']},
  'se7ExamVersions/older':{...context,examId:'older-exam'},
  'se7ExamVersions/wrong':{...context,studentId:'other-student',examId:'printed-exam',attendanceAuthorizationIds:['other']},
  'se7ExamResults/printed':{studentId:'aluno',versionId:'printed',examId:'printed-exam',scores:{anatomy:{grade:5}}},
  'se7ExamResults/older':{studentId:'aluno',versionId:'older',examId:'older-exam',scores:{nursing:{grade:4}}},
  'se7ExamResults/wrong':{studentId:'aluno',versionId:'wrong',examId:'printed-exam',scores:{other:{grade:5}}},
  ['se7ExamAttendanceAuthorizations/'+decisionId]:{...context,examId:'older-exam',subjectIds:['nursing','uncorrected']}
 };
 const db={collection:name=>({doc:id=>({get:async()=>{
  const data=docs[name+'/'+id];return {exists:!!data,data:()=>data};
 }})})};
 const expected={authorizations:{anatomy:{semester:'2026/2',versionId:'printed'},nursing:{semester:'2026/2',versionId:'older'}}};
 assert.deepEqual(await gradeAttendanceAuthorizations(db,{studentId:'other-student'},{role:'aluno',studentId:'aluno'}),expected);
 assert.deepEqual(await gradeAttendanceAuthorizations(db,{studentId:'aluno'},{role:'master'}),expected);
 await assert.rejects(gradeAttendanceAuthorizations(db,{studentId:'aluno'},{role:'secretaria',profile:{poloId:'outro'}}),{status:403});
 await assert.rejects(gradeAttendanceAuthorizations(db,{studentId:'aluno'},{role:'consultor'}),{status:403});
});
