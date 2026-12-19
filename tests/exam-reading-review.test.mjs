import test from 'node:test';import assert from 'node:assert/strict';import {resolveAnswers,score} from '../server/exams.mjs';
test('conferência obrigatória respeita cartão físico, inclusive branco e múltipla',()=>{
 const answers=[{type:'blank',choice:null},{type:'multiple',choice:null},{type:'single',choice:1},{type:'unclear',choice:null}];
 const questions=answers.map((_,i)=>({subjectId:'s',subjectName:'Disciplina',correct:i}));
 assert.throws(()=>resolveAnswers(answers,{},[],true),/questão 1/);
 assert.throws(()=>resolveAnswers(answers,{0:{type:'single',choice:0}},[],true),/questão 2/);
 const review={0:{type:'single',choice:0},1:{type:'single',choice:1},2:{type:'single',choice:2},3:{type:'single',choice:3}};
 assert.equal(score(questions,resolveAnswers(answers,review,[],true)).s.grade,5);
 const blank=resolveAnswers(answers,{...review,0:{type:'blank'}},[],true);
 assert.equal(score(questions,blank).s.grade,3.75);
 const annulments=[{index:3}];delete review[3];
 assert.equal(score(questions,resolveAnswers(answers,review,annulments,true),annulments).s.grade,5);
});
