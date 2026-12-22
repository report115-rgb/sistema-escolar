import {assertTrialStudentAccess,trialGraceMs} from '../server/eja-partner-plan-values.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {financeFixture} from './finance-fixture.mjs';
import {partnerEnrollmentOffer} from '../server/eja-partner-asaas.mjs';
import {partnerAccess,partnerReferral,partnerAction} from '../server/eja-partners.mjs';
const now=Date.parse('2026-12-07T12:00:00Z');
test('trial expiration and suspension fail closed',()=>{
 assert.equal(partnerAccess({active:true,state:'trial',trialEndsAt:'2026-12-08T12:00:00Z'},now),'trial');
 assert.equal(partnerAccess({active:true,state:'trial',trialEndsAt:'2026-12-07T12:00:00Z'},now),'expired');
 assert.equal(partnerAccess({active:false,state:'active'},now),'suspended');
 assert.equal(partnerAccess({active:true,state:'trial',trialEndsAt:'invalid'},now),'expired');
});
test('real enrollment requires active partner and EJA course',async()=>{
 const db=financeFixture(),uid='parceiro_test',ref='se7EjaPartners/'+uid;
 const data={partnerId:uid},course={nivel:'Supletivo',ejaMode:'modular'};
 db.data.set(ref,{active:true,state:'active',mode:'both',studentLimit:10,usedSlots:0});
 await assert.rejects(db.runTransaction(tx=>partnerReferral(db,tx,data,course)),{status:409});
 await assert.rejects(db.runTransaction(tx=>partnerReferral(db,tx,data,{nivel:'Tecnico'})),{status:400});
 db.data.set(ref,{active:true,state:'trial',trialEndsAt:'2099-01-01'});
 await assert.rejects(db.runTransaction(tx=>partnerReferral(db,tx,data,course)),{status:403});
 assert.equal(db.data.get(ref).usedSlots,undefined);
});
test('partner cannot read another partner student or manage accounts',async()=>{
 const db={collection:name=>({doc:()=>({get:async()=>({data:()=>name==='students'?{partnerId:'parceiro_other'}:{active:true,state:'active'}})})})};
 const u={uid:'parceiro_test',role:'parceiro'};
 await assert.rejects(partnerAction(db,null,{action:'eja-partner-student',id:'student1'},u),{status:404});
 await assert.rejects(partnerAction(db,null,{action:'eja-partner-list'},u),{status:403});
 await assert.rejects(partnerAction(db,null,{action:'eja-partner-dashboard'},{role:'consultor'}),{status:403});
});

test('commercial license expires at the exact deadline',()=>{
 assert.equal(partnerAccess({active:true,state:'active',licenseEndsAt:'2026-12-08T12:00:00Z'},now),'active');
 assert.equal(partnerAccess({active:true,state:'active',licenseEndsAt:'2026-12-07T12:00:00Z'},now),'expired');
 assert.equal(partnerAccess({active:true,state:'active',licenseEndsAt:'invalid'},now),'expired');
});
test('partner cannot modify plans or renew own license',async()=>{
 const u={uid:'parceiro_test',role:'parceiro'};
 await assert.rejects(partnerAction({collection:()=>({doc:()=>({get:async()=>({data:()=>undefined})})})},null,{action:'eja-partner-plan-save'},u),{status:403});
 await assert.rejects(partnerAction({collection:()=>({doc:()=>({get:async()=>({data:()=>undefined})})})},null,{action:'eja-partner-license-renew'},u),{status:403});
});


test('demonstração usa a franquia Completo e escolha posterior fica pendente sem cobrança',async()=>{
 const db=financeFixture(),uid='parceiro_test',ref='se7EjaPartners/'+uid;
 const u={uid,role:'parceiro'};
 const call=(action,fields={})=>partnerAction(db,null,{action:'eja-partner-'+action,...fields},u);
 const profile={active:true,state:'trial',trialEndsAt:'2099-01-01',name:'Instituição'};
 db.data.set(ref,profile);
 db.data.set('se7EjaPartnerPlans/se7-completo',{active:true,name:'Completo',monthlyCents:50000,days:30,mode:'both',studentLimit:64,operatorLimit:4});
 db.data.set('se7EjaPartnerPlans/se7-modular',{active:true,name:'Modular',monthlyCents:30000,days:30,mode:'modular',studentLimit:30});
 db.data.set('courses/modular',{nivel:'Supletivo',ejaMode:'modular'});
 const trial=await call('dashboard');
 assert.equal(trial.profile.capacity,64);
 assert.equal(trial.profile.operatorLimit,4);
 assert.equal(trial.profile.mode,'both');
 assert.equal((await call('operators-list')).included,4);
 assert.equal((await partnerEnrollmentOffer(db,uid,{demo:true})).receivingEnabled,false);
 await assert.rejects(partnerEnrollmentOffer(db,uid),{status:409});
 const result=await call('demo-enroll',{courseId:'modular',requestId:'enrollment1'});
 assert.equal(result.simulated,true);
 assert.equal((await call('student',{id:'form-enrollment1'})).mode,'modular');
 assert.equal(db.data.get(ref).usedSlots,undefined);
 await assert.rejects(call('trial-plan-request',{planId:'se7-modular'}),{status:403});
 db.data.set(ref,{...db.data.get(ref),trialEndsAt:'2000-01-01'});
 assert.equal((await call('trial-plans')).rows.length,2);
 await call('trial-plan-request',{id:'parceiro_outro',planId:'se7-modular'});
 assert.equal(db.data.get(ref).requestedPlanName,'Modular');
 assert.equal(db.data.get(ref).state,'trial');
 assert.equal(db.data.get(ref).planId,undefined);
 assert.ok(db.writes.every(path=>path.startsWith(ref)));
});

test('prazo de sete dias bloqueia somente os alunos do parceiro sem pagamento',async()=>{
 const db=financeFixture(),uid='parceiro_expirado',ref='se7EjaPartners/'+uid;
 const trialEndsAt='2026-12-07T12:00:00Z',deadline=Date.parse(trialEndsAt)+trialGraceMs;
 db.data.set(ref,{active:true,state:'trial',trialEndsAt,requestedPlanId:'completo'});
 await assertTrialStudentAccess(db,{partnerId:uid},deadline-1);
 await assert.rejects(assertTrialStudentAccess(db,{partnerId:uid},deadline),{status:403,message:'Seu acesso foi bloqueado. Entre em contato com a instituição.'});
 await assertTrialStudentAccess(db,{},deadline);
 await assertTrialStudentAccess(db,{partnerId:'parceiro_outro'},deadline);
 const u={uid,role:'parceiro'};
 await assert.rejects(partnerAction(db,null,{action:'eja-partner-profile-get'},u),{status:403});
 db.data.set(ref,{active:true,state:'active'});
 await assertTrialStudentAccess(db,{partnerId:uid},deadline);
});
