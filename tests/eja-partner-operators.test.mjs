import {partnerEnrollmentOffer} from '../server/eja-partner-asaas.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {financeFixture} from './finance-fixture.mjs';
import {partnerAction,partnerIdentity} from '../server/eja-partners.mjs';
import {includedOperators,operatorCollection} from '../server/eja-partner-operators.mjs';
import {partnerSlotsWebhook} from '../server/eja-partner-slots.mjs';

test('titular tem franquia própria; adicional libera somente após confirmação do Pix',async t=>{
 const db=financeFixture(),owner={uid:'parceiro_a',role:'parceiro'};
 const auth={createUser:async()=>{},deleteUser:async()=>{}};
 db.data.set('se7EjaPartners/'+owner.uid,{name:'Parceiro A',active:true,state:'active',mode:'prova-unica',planId:'plano',licenseEndsAt:'2099-01-01',studentLimit:20});
 db.data.set('se7EjaPartnerPlans/plano',{operatorMonthlyCents:1500});
 assert.deepEqual(['both','modular','prova-unica'].map(includedOperators),[4,3,2]);
 const api=(action,data={})=>partnerAction(db,auth,{action:'eja-partner-'+action,...data},owner);
 for(let i=1;i<=3;i++){
  const result=await api('operators-create',{name:'Operador '+i,email:'op'+i+'@example.test',password:'Senha-Mock1234'});
  assert.equal(result.requiresPayment,i===3);
 }
 const {rows}=await api('operators-list');
 assert.equal(rows.length,3);
 const operator=await partnerIdentity(db,{uid:rows[0].id});
 assert.equal(operator.uid,owner.uid);
 await assert.rejects(partnerAction(db,auth,{action:'eja-partner-pricing-save'},operator),{status:403});
 await assert.rejects(partnerAction(db,auth,{action:'eja-partner-operators-list'},operator),{status:403});
 await assert.rejects(partnerIdentity(db,{uid:rows[2].id}),{status:403});

 for(const [name,value] of Object.entries({ASAAS_ENABLED:'true',ASAAS_CREATE_ENABLED:'true',ASAAS_API_KEY:'mock',ASAAS_WEBHOOK_TOKEN:'mock'})){
  const previous=process.env[name];process.env[name]=value;
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 let payment,requests=0;
 t.mock.method(globalThis,'fetch',async(value,options)=>{
  requests++;
  const path=new URL(value).pathname;
  if(path==='/v3/customers')return Response.json({data:[{id:'cus_mock',cpfCnpj:'52998224725',externalReference:'se7-partner:parceiro_a'}]});
  if(path==='/v3/payments'&&options.method==='POST'){
   const body=JSON.parse(options.body);assert.equal(body.value,15);
   payment={...body,id:'pay_mock',status:'PENDING'};return Response.json(payment);
  }
  if(path.endsWith('/pixQrCode'))return Response.json({encodedImage:'',payload:'mock'});
  assert.equal(path,'/v3/payments/pay_mock');
  return Response.json(payment);
 });
 const payload={requestId:'op-month-1',operatorId:rows[2].id,cpfCnpj:'52998224725',operatorMonthlyCents:1500};
 await assert.rejects(api('slots-buy',{...payload,operatorMonthlyCents:1}),{status:409});
 assert.equal(requests,0);
 assert.equal((await api('slots-buy',payload)).state,'pending');
 assert.equal((await api('slots-buy',{...payload,requestId:'different-id'})).id,'op-month-1');
 await assert.rejects(partnerIdentity(db,{uid:rows[2].id}),{status:403});
 payment.status='CONFIRMED';
 await partnerSlotsWebhook(db,{payment});
 const key=operatorCollection+'/'+rows[2].id;
 const until=db.data.get(key).paidUntil;
 assert.equal((await partnerIdentity(db,{uid:rows[2].id})).uid,owner.uid);
 await partnerSlotsWebhook(db,{payment});
 assert.equal(db.data.get(key).paidUntil,until);
 assert.equal(db.data.get('se7EjaPartners/'+owner.uid).studentLimit,20);
 payment.status='REFUNDED';
 await partnerSlotsWebhook(db,{payment});
 await assert.rejects(partnerIdentity(db,{uid:rows[2].id}),{status:403});
});

test('logomarca pertence ao parceiro titular e permanece isolada no painel',async()=>{
 const db=financeFixture(),master={uid:'master',role:'master'};
 const owner={uid:'parceiro_a',role:'parceiro'},other={uid:'parceiro_b',role:'parceiro'};
 const action='eja-partner-brand-save';
 for(const u of [owner,other])db.data.set('se7EjaPartners/'+u.uid,{state:'trial',active:true,trialEndsAt:'2099-01-01',name:u.uid});
 const logo='data:image/webp;base64,'+Buffer.from('RIFF0000WEBP').toString('base64');
 await assert.rejects(partnerAction(db,null,{action,logo:'data:image/svg+xml,test'},owner),{status:400});
 await assert.rejects(partnerAction(db,null,{action,logo},master),{status:403});
 await assert.rejects(partnerAction(db,null,{action,logo,previewPartnerId:owner.uid},master),{status:403});
 const demoId='parceiro_se7_homologacao';
 db.data.set('se7EjaPartners/'+demoId,{state:'trial',active:true,isDemo:true,trialEndsAt:'2099-01-01',name:'Teste'});
 assert.deepEqual(await partnerAction(db,null,{action,logo,previewPartnerId:demoId},master),{logo});
 assert.equal(db.data.get('se7EjaPartners/'+demoId).institutionLogo,logo);
 assert.equal(db.data.get('se7EjaPartners/'+owner.uid).institutionLogo,undefined);
 await assert.rejects(partnerAction(db,null,{action,logo},{...owner,operatorUid:'op'}),{status:403});
 assert.deepEqual(await partnerAction(db,null,{action,logo},owner),{logo});
 const dashboard={action:'eja-partner-dashboard'};
 assert.equal((await partnerAction(db,null,dashboard,owner)).profile.institutionLogo,logo);
 assert.equal((await partnerAction(db,null,dashboard,other)).profile.institutionLogo,'');
 assert.equal((await partnerAction(db,null,{...dashboard,previewPartnerId:owner.uid},master)).profile.institutionLogo,logo);
 await partnerAction(db,null,{action,logo:''},owner);
 assert.equal((await partnerAction(db,null,dashboard,owner)).profile.institutionLogo,'');
});

test('Master configura franquia operacional e taxas de adesão sem emitir cobrança',async()=>{
 const db=financeFixture(),master={uid:'master',role:'master'};
 const action='eja-partner-plan-save',owner={uid:'parceiro_config',role:'parceiro'};
 const base={action,id:'configurado',name:'Plano Configurável',mode:'both',monthlyCents:50000,
  days:30,studentLimit:100,extraCents:1000,operatorMonthlyCents:2000};
 const addonConfig={operatorLimit:2,studentAdmissionCents:1000,operatorAdmissionCents:4000};
 await assert.rejects(partnerAction(db,null,{...base,addonConfig:{...addonConfig,operatorLimit:-1}},master),{status:400});
 await assert.rejects(partnerAction(db,null,{...base,addonConfig},owner),{status:403});
 await partnerAction(db,null,{...base,addonConfig},master);
 const saved=db.data.get('se7EjaPartnerPlans/configurado');
 for(const [key,value] of Object.entries(addonConfig))assert.equal(saved[key],value);
 db.data.set('se7EjaPartners/'+owner.uid,{active:true,state:'active',mode:'both',planId:base.id});
 const list=await partnerAction(db,null,{action:'eja-partner-operators-list'},owner);
 assert.equal(list.included,2);
 assert.equal(list.monthlyCents,2000);
 assert.equal(db.writes.some(path=>path.startsWith('se7EjaPartnerSlotOrders/')),false);
});


test('edições do plano e preços de matrícula aparecem sem renovar a licença do parceiro',async()=>{
 const db=financeFixture(),uid='parceiro_demo',master={uid:'master',role:'master'};
 db.data.set('se7EjaPartners/'+uid,{name:'Demonstração',isDemo:true,active:true,state:'active',licenseEndsAt:'2099-01-01',
  plan:'Nome anterior',planId:'plano',monthlyCents:50000,extraCents:1000,studentLimit:80});
 const action=(name,body)=>partnerAction(db,null,{action:'eja-partner-'+name,...body},master);
 await action('plan-save',{id:'plano',name:'Plano atualizado',mode:'both',days:30,monthlyCents:55000,studentLimit:50,extraCents:1800});
 await action('pricing-save',{previewPartnerId:uid,pricing:{single:{enabled:true,cashCents:32100,cardCents:35000},modular:{
  3:{enabled:true,monthlyCents:12300,cardCents:40000},6:{enabled:false},9:{enabled:false}
 }}});
 const {profile}=await action('dashboard',{previewPartnerId:uid});
 assert.equal(profile.plan,'Plano atualizado');
 assert.equal(profile.monthlyCents,55000);
 assert.equal(profile.extraCents,1800);
 assert.equal(profile.capacity,80);
 assert.equal(profile.licenseEndsAt,'2099-01-01');
 const offer=await partnerEnrollmentOffer(db,uid,{demo:true});
 assert.equal(offer.pricing.single.cashCents,32100);
 assert.equal(offer.pricing.modular[3].monthlyCents,12300);
 assert.equal(offer.pricing.single.cardCents,35000);
 assert.equal(offer.pricing.modular[3].cardCents,40000);
 assert.equal(offer.receivingEnabled,false);
});
