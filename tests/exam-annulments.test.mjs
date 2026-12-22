import test from 'node:test';
import assert from 'node:assert/strict';
import {annulledQuestions,score} from '../server/exam-annulments.mjs';
const subjectName='Saúde Indígena, Quilombola e de Comunidades Ribeirinhas';
const bad={id:'defective',subjectId:'s1',subjectName,text:'A atuação do técnico de enfermagem na comunidade ribeirinha deve considerar, principalmente:',correct:2};
const valid=Array.from({length:4},(_,i)=>({id:'valid'+i,subjectId:'s1',subjectName,text:'Questão '+i,correct:1}));
const other={...bad,id:'other',subjectId:'s2',subjectName:'Anatomia'};
test('anulação acompanha a questão em cada versão e redistribui os cinco pontos',()=>{
 for(let position=0;position<5;position++){
  const questions=[...valid];questions.splice(position,0,bad);questions.push(other);
  const version={kind:'simulation',eventDate:'2026-12-19',questions};
  const annulments=annulledQuestions(version);
  assert.deepEqual(annulments.map(q=>q.index),[position]);
  for(let n=0;n<=4;n++)for(const mark of [{type:'blank'},{type:'single',choice:2},{type:'multiple'},{type:'rasura'},{type:'unclear'}]){
   let remaining=n;
   const answers=questions.map((q,i)=>i===position?mark:q===other?{type:'single',choice:2}:remaining-->0?{type:'single',choice:1}:{type:'blank'});
   const result=score(questions,answers,annulments);
   assert.equal(result.s1.grade,n*1.25);assert.equal(result.s1.total,4);assert.equal(result.s1.annulled,1);assert.equal(result.s2.grade,5);
  }
 }
});
test('não afeta outras datas, provas ou enunciados',()=>{
 const questions=[bad,{...bad,text:'Outro enunciado'}];
 assert.equal(annulledQuestions({kind:'simulation',eventDate:'2026-12-20',questions}).length,0);
 assert.equal(annulledQuestions({kind:'single',eventDate:'2026-12-19',questions}).length,0);
 assert.equal(annulledQuestions({kind:'simulation',eventDate:'2026-12-19',questions}).length,1);
 assert.equal(score([bad],[{type:'single',choice:2}]).s1.grade,5);
});
