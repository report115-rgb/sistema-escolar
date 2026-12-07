import test from 'node:test';
import assert from 'node:assert/strict';
import {partnerAccess,partnerReferral,partnerAction} from '../server/eja-partners.mjs';
const now=Date.parse('2026-12-07T12:00:00Z');
test('trial expiration and suspension fail closed',()=>{
 assert.equal(partnerAccess({active:true,state:'trial',trialEndsAt:'2026-12-08T12:00:00Z'},now),'trial');
 assert.equal(partnerAccess({active:true,state:'trial',trialEndsAt:'2026-12-07T12:00:00Z'},now),'expired');
 assert.equal(partnerAccess({active:false,state:'active'},now),'suspended');
 assert.equal(partnerAccess({active:true,state:'trial',trialEndsAt:'invalid'},now),'expired');
});
test('real enrollment requires active partner and EJA course',async()=>{
 const db={collection:()=>({doc:id=>({id})})};
 const tx={get:async()=>({data:()=>({active:true,state:'active'})})};
 const data={partnerId:'parceiro_test'};
 assert.deepEqual(await partnerReferral(db,tx,data,{nivel:'Supletivo',ejaMode:'modular'}),{partnerId:'parceiro_test',enrollmentSource:'partner'});
 await assert.rejects(partnerReferral(db,tx,data,{nivel:'Tecnico'}),{status:400});
 await assert.rejects(partnerReferral(db,{get:async()=>({data:()=>({active:true,state:'trial',trialEndsAt:'2099-01-01'})})},data,{nivel:'Supletivo',ejaMode:'prova-unica'}),{status:403});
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
