import test from 'node:test';
import assert from 'node:assert/strict';
import {financeFixture} from './finance-fixture.mjs';
import {enrollmentPoloIds,needsEnrollmentPolo,publicEnrollmentPolo} from '../server/public-enrollment-polo.mjs';
import {activeAccess} from '../server/polos.mjs';

test('matrículas EJA online seguem para a Matriz sem polo e sem dependência de polo no login',async()=>{
 const unusableDb={collection(){assert.fail('O fluxo online não deve consultar polos.');}};
 for(const course of [{ejaMode:'prova-unica'},{ejaMode:'modular',modularDelivery:'online'},{ejaMode:'modular'}]){
  assert.equal(needsEnrollmentPolo(course),false);
  const polo=await publicEnrollmentPolo(unusableDb,'course',course,'vigia');
  assert.deepEqual(polo,{id:'',name:''});
  const student={role:'aluno',student:{poloId:polo.id}};
  assert.equal(await activeAccess(unusableDb,student),student);
 }
});

test('cursos com polo validam disponibilidade e preservam catálogos legados sem turma vinculada',async()=>{
 const db=financeFixture();
 const technical={nivel:'Técnico'};
 const presential={ejaMode:'modular',modularDelivery:'presencial'};
 for(const course of [technical,presential]){
  assert.equal(needsEnrollmentPolo(course),true);
  await assert.rejects(publicEnrollmentPolo(db,'c',course,''),{status:400});
  assert.equal((await publicEnrollmentPolo(db,'c',course,'p')).id,'p');
 }
 const group={courseId:'c',poloId:'p'};
 db.data.set('classes/group',group);
 db.data.set('classes/other',{courseId:'other',poloId:'q'});
 assert.deepEqual(enrollmentPoloIds('c',[group],['p','q']),['p']);
 await assert.rejects(publicEnrollmentPolo(db,'c',technical,'q'),/ofereça/);
 db.data.set('polos/p',{name:'Colares',active:false});
 await assert.rejects(publicEnrollmentPolo(db,'c',technical,'p'),/polo ativo/);
});
