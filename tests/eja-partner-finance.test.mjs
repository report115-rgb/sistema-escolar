import test from 'node:test';
import assert from 'node:assert/strict';
import {createCipheriv,createHash,hkdfSync} from 'node:crypto';
import {financeFixture} from './finance-fixture.mjs';
import {partnerStudentInvoices,partnerStudentCharge,partnerChargeAction,receivePartnerWebhook,reservePartnerCharges,partnerPaymentSchedule,preparePartnerEnrollment} from '../server/eja-partner-asaas.mjs';
import {schedulingAction} from '../server/eja-reschedule.mjs';

test('emissão, baixa e reagendamento consultam somente a conta individual da matrícula',async t=>{
 const db=financeFixture();
 db.getAll=(...refs)=>Promise.all(refs.map(ref=>ref.get()));
 const key=Buffer.alloc(32,7);
 const settings={SE7_PARTNER_ASAAS_ENCRYPTION_KEY:key.toString('base64'),SE7_PARTNER_BILLING_ENABLED:'true',SE7_PARTNER_ASAAS_MODE:'sandbox',ASAAS_API_KEY:'central'};
 for(const [name,value] of Object.entries(settings)){
  const previous=process.env[name];
  process.env[name]=value;
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 const uid='parceiro_alfa',other='parceiro_beta',sid='aluno1',studentAuth={role:'aluno',uid:'login1',studentId:sid};
 const account='se7PartnerAsaasPrivate/'+uid;
 const tax='12345678000100',cpf='12345678901',iv=Buffer.alloc(12,1);
 const cipher=createCipheriv('aes-256-gcm',key,iv);
 cipher.setAAD(Buffer.from(uid));
 const ciphertext=Buffer.concat([cipher.update('individual-alfa'),cipher.final()]);
 db.data.set(account,{encrypted:{iv:iv.toString('base64'),tag:cipher.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')},webhookId:'hook',state:'webhook_configured',approval:'APPROVED',taxId:tax,environment:'sandbox'});
 db.data.set('se7EjaPartners/'+uid,{active:true,state:'active',licenseEndsAt:'2099-01-01',businessProfile:{taxId:tax}});
 db.data.set('students/'+sid,{partnerId:uid,se7AuthUid:'login1',status:'Ativo',cpf,fullname:'Aluno Teste',courseId:'single',enrollmentDate:'2000-01-01',controleEJA:{dataInicio:'2000-02-03T08:00:00-03:00'},partnerFinance:{billingType:'PIX'}});
 db.data.set('students/aluno2',{partnerId:other,se7AuthUid:'login2',status:'Ativo'});
 db.data.set('courses/single',{nivel:'Supletivo',ejaMode:'prova-unica'});
 await db.runTransaction(tx=>reservePartnerCharges(tx,db,uid,sid,[{term:1,amountCents:8000,dueDate:'2090-01-01'}]));
 await db.runTransaction(tx=>reservePartnerCharges(tx,db,other,'aluno2',[{term:1,amountCents:9100,dueDate:'2090-01-01'}]));
 const calls=[],payments=new Map();
 const checkoutPayments=[];
 t.mock.method(globalThis,'fetch',async(input,options)=>{
  const url=new URL(input),method=options.method,path=url.pathname,body=JSON.parse(options.body||'null');
  calls.push({method,path});
  assert.equal(url.hostname,'api-sandbox.asaas.com');
  assert.equal(options.headers.access_token,'individual-alfa');
  if(path==='/v3/myAccount/commercialInfo/')return Response.json({cpfCnpj:tax});
  if(path==='/v3/customers/cus_1')return Response.json({id:'cus_1',cpfCnpj:cpf});
  if(path==='/v3/customers')return Response.json({data:[{id:'cus_1',cpfCnpj:cpf}]});
  if(path==='/v3/checkouts'&&method==='POST'){
   assert.deepEqual(body.chargeTypes,['DETACHED','INSTALLMENT']);
   assert.equal(body.installment.maxInstallmentCount,12);
   assert.equal(body.items[0].value,1400);
   return Response.json({id:'checkout_1'});
  }
  if(url.searchParams.get('checkoutSession')==='checkout_1')return Response.json({data:checkoutPayments});
  if(path==='/v3/payments'&&method==='GET')return Response.json({data:[]});
  if(path==='/v3/payments'&&method==='POST'){
   const id='pay_'+(payments.size+1),p={...body,id,status:'PENDING',invoiceUrl:'https://sandbox.asaas.com/i/'+id};
   payments.set(id,p);return Response.json(p);
  }
  assert.ok(payments.has(path.split('/').at(-1)));
  return Response.json(payments.get(path.split('/').at(-1)));
 });
 await assert.rejects(partnerStudentInvoices(db,{...studentAuth,studentId:'aluno2'}),{status:403});
 await assert.rejects(partnerStudentCharge(db,{...studentAuth,uid:'login2'},1,true),{status:403});
 await assert.rejects(partnerChargeAction(db,{action:'eja-partner-charges-emit',studentId:sid,chargeId:sid+'_1'},{role:'parceiro',uid:other}),{status:404});
 assert.equal(calls.length,0);
 assert.deepEqual((await partnerStudentInvoices(db,studentAuth)).rows.map(x=>[x.amount,x.canEmit]),[[80,true]]);

 const issued=await partnerStudentCharge(db,studentAuth,1,true);
 assert.equal(issued.state,'pending');
 assert.equal(payments.get('pay_1').billingType,'PIX');
 await partnerStudentCharge(db,studentAuth,1,true);
 assert.equal(calls.filter(c=>c.method==='POST'&&c.path==='/v3/payments').length,1);
 const webhookToken=partner=>createHash('sha256').update(Buffer.from(hkdfSync('sha256',key,Buffer.from(partner),Buffer.from('se7-partner-webhook-v1'),32))).digest('hex');
 const event={id:'evt_1',event:'PAYMENT_CONFIRMED',payment:{id:'pay_1',status:'CONFIRMED'}};
 await assert.rejects(receivePartnerWebhook(db,uid,webhookToken(other),event),{status:403});
 await receivePartnerWebhook(db,uid,webhookToken(uid),event);
 assert.notEqual(db.data.get('students/'+sid).partnerFinance.paymentState,'confirmed');
 const payment=payments.get('pay_1');
 Object.assign(payment,{status:'CONFIRMED',paymentDate:'2026-12-07',value:81});
 await assert.rejects(partnerStudentCharge(db,studentAuth,1,false),{status:409});
 payment.value=80;
 await receivePartnerWebhook(db,uid,webhookToken(uid),event);
 assert.equal(db.data.get('students/'+sid).controleEJA.apostilaAtiva,true);
 assert.equal(db.data.get('students/'+sid).partnerFinance.paymentState,'confirmed');
 assert.equal(db.data.get('students/aluno2').partnerFinance,undefined);

 const reschedule={action:'eja-reschedule-request',acceptFee:true};
 assert.deepEqual(await schedulingAction(db,reschedule,studentAuth,sid),{term:'r1'});
 assert.deepEqual(await schedulingAction(db,reschedule,studentAuth,sid),{term:'r1'});
 const fee=await partnerStudentCharge(db,studentAuth,'r1',true);
 assert.equal(fee.amountCents,3000);
 assert.equal(payments.get('pay_2').billingType,'BOLETO');
 assert.equal((await partnerStudentInvoices(db,studentAuth)).rows.length,1);
 assert.deepEqual(db.writes.filter(path=>/^(financeLogs|se7EjaBillingJobs)\//.test(path)),[]);
 Object.assign(payments.get('pay_2'),{status:'RECEIVED',paymentDate:'2026-12-07'});
 await partnerStudentCharge(db,studentAuth,'r1',false);
 assert.equal(db.data.get('se7EjaReschedules/'+sid).fees.r1.state,'confirmed');
 payment.status='REFUNDED';
 await partnerStudentCharge(db,studentAuth,1,false);
 assert.equal(db.data.get('students/'+sid).controleEJA.apostilaAtiva,false);

 const cardSid='aluno_cartao',cardAuth={uid:'login_card',role:'aluno',studentId:cardSid};
 db.data.set('students/'+cardSid,{...db.data.get('students/'+sid),se7AuthUid:cardAuth.uid,partnerFinance:{choice:'card',paymentState:'pending'}});
 await db.runTransaction(tx=>reservePartnerCharges(tx,db,uid,cardSid,[{term:1,amountCents:120000,dueDate:'2090-01-01'}]));
 assert.deepEqual((await partnerStudentInvoices(db,cardAuth)).rows[0].billingOptions,['CREDIT_CARD']);
 await assert.rejects(partnerStudentCharge(db,cardAuth,1,true,'PIX'),{status:400});
 const cardCharge=await partnerStudentCharge(db,cardAuth,1,true,'CREDIT_CARD');
 assert.equal(cardCharge.amountCents,120000);
 assert.equal(payments.get('pay_3').billingType,'CREDIT_CARD');
 assert.equal(cardCharge.invoiceUrl,'https://sandbox.asaas.com/i/pay_3');

 const hostedSid='aluno_checkout',hostedAuth={uid:'login_checkout',role:'aluno',studentId:hostedSid};
 db.data.set('students/'+hostedSid,{...db.data.get('students/'+cardSid),se7AuthUid:hostedAuth.uid});
 await db.runTransaction(tx=>reservePartnerCharges(tx,db,uid,hostedSid,[{term:1,amountCents:140000,dueDate:'2090-01-01',hostedCard:true}]));
 const checkout=await partnerStudentCharge(db,hostedAuth,1,true);
 assert.equal(checkout.invoiceUrl,'https://sandbox.asaas.com/checkoutSession/show?id=checkout_1');
 assert.equal((await partnerStudentInvoices(db,hostedAuth)).rows[0].canSync,true);
 await partnerStudentCharge(db,hostedAuth,1,true);
 assert.equal(calls.filter(c=>c.path==='/v3/checkouts').length,1);
 const installment={installment:'ins_1',customer:'cus_1',checkoutSession:'checkout_1',billingType:'CREDIT_CARD',value:700,status:'CONFIRMED',paymentDate:'2026-12-07'};
 checkoutPayments.push({...installment,id:'pay_card_1'});
 assert.equal((await partnerStudentCharge(db,hostedAuth,1,false)).state,'pending');
 checkoutPayments.push({...installment,id:'pay_card_2'});
 await receivePartnerWebhook(db,uid,webhookToken(uid),{id:'evt_card',event:'CHECKOUT_PAID',checkout:{id:'checkout_1'}});
 assert.equal(db.data.get('students/'+hostedSid).partnerFinance.paymentState,'confirmed');
 checkoutPayments[1].status='REFUNDED';
 await receivePartnerWebhook(db,uid,webhookToken(uid),{id:'evt_card_refund',event:'PAYMENT_REFUNDED',payment:{id:'pay_card_2',checkoutSession:'checkout_1'}});
 assert.equal(db.data.get('students/'+hostedSid).partnerFinance.paymentState,'pending');

 const cashSid='aluno_vista',cashAuth={uid:'login_cash',role:'aluno',studentId:cashSid};
 db.data.set('students/'+cashSid,{...db.data.get('students/'+sid),se7AuthUid:cashAuth.uid,partnerFinance:{choice:'cash',billingType:null,paymentState:'pending'}});
 await db.runTransaction(tx=>reservePartnerCharges(tx,db,uid,cashSid,[{term:1,amountCents:90000,dueDate:'2090-01-01'}]));
 assert.deepEqual((await partnerStudentInvoices(db,cashAuth)).rows[0].billingOptions,['PIX','BOLETO']);
 await assert.rejects(partnerStudentCharge(db,cashAuth,1,true,'CREDIT_CARD'),{status:400});
 await partnerStudentCharge(db,cashAuth,1,true,'BOLETO');
 await partnerStudentCharge(db,cashAuth,1,true,'PIX');
 assert.equal(payments.get('pay_4').billingType,'BOLETO');
 assert.equal(payments.size,4);
});


test('matrícula guarda apenas a condição escolhida e calcula cartão com os preços da instituição',async t=>{
 const previous=process.env.SE7_PARTNER_BILLING_ENABLED;
 process.env.SE7_PARTNER_BILLING_ENABLED='true';
 t.after(()=>{if(previous===undefined)delete process.env.SE7_PARTNER_BILLING_ENABLED;else process.env.SE7_PARTNER_BILLING_ENABLED=previous;});
 const db=financeFixture(),uid='parceiro_teste',course={nivel:'Supletivo',ejaMode:'prova-unica'};
 const pricing={single:{enabled:true,cashCents:100000,installmentsEnabled:true,installments:2,installmentCents:60000},
  modular:{3:{enabled:true,monthlyCents:31000}}};
 db.data.set('se7EjaPartners/'+uid,{active:true,state:'active',licenseEndsAt:'2099-01-01',studentLimit:50,usedSlots:1,studentPricing:pricing});
 db.data.set('se7PartnerAsaasPrivate/'+uid,{state:'webhook_configured',approval:'APPROVED',webhookId:'hook'});
 const plan=await preparePartnerEnrollment(db,uid,course,{partnerPaymentChoice:'card',partnerQuote:'120000'});
 assert.equal(plan.choice,'card');
 assert.equal(plan.billingType,null);
 assert.equal(plan.schedule.length,1);
 assert.equal(plan.schedule[0].amountCents,120000);
 await assert.rejects(preparePartnerEnrollment(db,uid,course,{partnerPaymentChoice:'card',partnerQuote:'100000'}),{status:409});
 assert.deepEqual(partnerPaymentSchedule(pricing,'modular',3,'card','2026-12-07').map(p=>p.amountCents),[93000]);
 const bank=await preparePartnerEnrollment(db,uid,course,{partnerPaymentChoice:'installments',partnerQuote:'60000,60000',partnerBillingType:'PIX'});
 assert.equal(bank.billingType,null);
 assert.equal(bank.schedule.length,2);
 pricing.single.cardCents=135000;
 pricing.modular[3].cardCents=101000;
 const customCard=await preparePartnerEnrollment(db,uid,course,{partnerPaymentChoice:'card',partnerQuote:'135000'});
 assert.equal(customCard.schedule[0].amountCents,135000);
 assert.equal(customCard.schedule[0].hostedCard,true);
 assert.deepEqual(partnerPaymentSchedule(pricing,'modular',3,'card','2026-12-07').map(p=>p.amountCents),[101000]);
 await assert.rejects(preparePartnerEnrollment(db,uid,course,{partnerPaymentChoice:'card',partnerQuote:'120000'}),{status:409});
});
