import test from 'node:test';import assert from 'node:assert/strict';import {assessmentEvents,assessmentDate,semesterOptions,semesterSubjects,calendarSemester} from '../assets/se7-exam-calendar.js';
const anatomy={id:'s',name:'Anatomia'},ethics={id:'e',name:'Ética'},events=[{id:'lesson',courseId:'c',classId:'g',eventType:'lesson',subject:'Anatomia',semestre:'2026.2',dates:['2026-08-01']},{id:'exam',courseId:'c',classId:'g',eventType:'exam',subject:' ANATOMIA ',semestre:'2026.2',dates:['2026-09-05']},{id:'ethics',courseId:'c',classId:'g',eventType:'exam',subject:'Etica',semestre:'2026/2',dates:['2026-10-03']},{id:'sim',courseId:'c',classId:'g',eventType:'simulation',semestre:'2026/2',dates:['2026-12-19']},{id:'old',courseId:'c',classId:'g',eventType:'simulation',semestre:'2026/1',dates:['2026-06-20']},{id:'other',courseId:'c',classId:'other',eventType:'exam',subject:'Anatomia',semestre:'2026/2',dates:['2026-09-06']}];
test('prova única oferece somente provas da disciplina e turma, sem aula ou simulado',()=>{assert.deepEqual(assessmentEvents(events,{classId:'g',courseId:'c',kind:'single',subject:anatomy,semester:'2026/2'}).map(e=>e.id),['exam']);assert.deepEqual(assessmentEvents(events,{classId:'g',courseId:'c',kind:'single',subject:ethics,semester:'2026/2'}).map(e=>e.id),['ethics']);});
test('simulado filtra o semestre e reconhece calendário legado pelo título específico',()=>{assert.deepEqual(assessmentEvents(events,{classId:'g',courseId:'c',kind:'simulation',semester:'2026/2'}).map(e=>e.id),['sim']);const legacy={id:'legacy',classId:'g',courseId:'c',subject:'Simulado Avaliativo Final de Semestre',eventType:'lesson',semestre:'2026/2',dates:['2026-12-20']};assert.equal(assessmentEvents([legacy],{classId:'g',courseId:'c',kind:'simulation'}).length,1);});
test('semestres vêm do calendário da disciplina; formatos são normalizados',()=>{assert.equal(calendarSemester('2026.2'),'2026/2');assert.equal(calendarSemester('texto'),'');assert.deepEqual(semesterOptions(events,{classId:'g',courseId:'c',subject:anatomy}),['2026/2']);assert.deepEqual(semesterSubjects([anatomy,ethics,{id:'x',name:'Não cadastrada'}],events,{classId:'g',courseId:'c',semester:'2026/2'}),[anatomy,ethics]);});
test('uma data é automática; várias exigem escolha entre datas cadastradas',()=>{assert.equal(assessmentDate(events[1]).value,'2026-09-05');const ev={dates:['2026-12-20','2026-12-19','2026-12-19']};assert.equal(assessmentDate(ev).value,'');assert.equal(assessmentDate(ev,'2026-12-20').value,'2026-12-20');assert.equal(assessmentDate(ev,'2026-12-21').value,'');assert.deepEqual(assessmentDate(ev).dates,['2026-12-19','2026-12-20']);});

test('detalha enunciado, alternativa e gabarito mesmo com cinco questões cadastradas',async()=>{
 const {simulationReadiness}=await import('../assets/se7-exam-calendar.js');
 const context={classId:'turma',courseId:'curso',semester:'2026/2'};
 const subject={id:'sus',name:'Legislação do SUS'};
 const events=[{...context,id:'evento',eventType:'simulation',dates:['2026-12-19']}];
 const questions=Array.from({length:5},()=>({subjectId:subject.id,text:'Pergunta',options:['A','B','C','D','E'],correct:0}));
 questions[2]={...questions[2],text:'',options:['A','B','','D','E'],correct:null};
 const check=simulationReadiness({...context,questions},[subject],events);
 assert.equal(check.ready,false);
 assert.deepEqual(check.pending,[{subject:subject.name,details:['Questão 3: enunciado ausente, alternativa C ausente, gabarito não selecionado']}]);
 questions[2]=questions[0];
 assert.equal(simulationReadiness({...context,questions},[subject],events).ready,true);
});

test('atividades listam apenas disciplinas do semestre e da turma presentes no calendário',async()=>{
 const {activityCalendar}=await import('../assets/se7-exam-calendar.js');
 const course={id:'enf',subjects:[{id:'bio',name:'Biossegurança'},{id:'sus',name:'Legislação do SUS'},{id:'etica',name:'Ética'}]};
 const group={id:'enf-001',poloId:'colares'};
 const base={classId:group.id,courseId:course.id,poloId:group.poloId,eventType:'lesson'};
 const result=activityCalendar([
  {...base,semestre:'2026.1',subject:'Biosseguranca'},
  {...base,semester:'2026/2',subjectId:'sus'},
  {...base,eventType:'simulation',semester:'2026/2',subjectId:'bio'},
  {...base,classId:'outra',semester:'2026/2',subjectId:'etica'},
  {...base,poloId:'outro',semester:'2026/2',subjectId:'etica'},
  {...base,semester:'2026/2',subjectId:'sus'}
 ],group,course);
 assert.deepEqual([...result.keys()],['2026/2','2026/1']);
 assert.deepEqual([...result.get('2026/2').keys()],['sus']);
 assert.deepEqual([...result.get('2026/1').keys()],['bio']);
 assert.equal(activityCalendar([],group,course).size,0);
});
