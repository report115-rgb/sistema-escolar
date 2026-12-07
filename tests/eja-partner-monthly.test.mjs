import test from 'node:test';
import assert from 'node:assert/strict';
import {financeFixture} from './finance-fixture.mjs';
import {firstDue,followingDue,billingToday} from '../server/eja-partner-cycle.mjs';
import {issueMonthly,monthlyTotals,partnerMonthlyWebhook} from '../server/eja-partner-monthly.mjs';

test('fechamento do dia 10 usa horário de Brasília e separa adesão de mensalidade',()=>{
 assert.equal(billingToday(new Date('2026-12-10T02:59:59Z')),'2026-12-09');
 assert.equal(firstDue('2026-12-09'),'2026-12-10');
 assert.equal(firstDue('2026-12-10'),'2027-01-10');
 assert.equal(followingDue('2026-12-10'),'2027-01-10');
 assert.deepEqual(monthlyTotals(50000,[
  {state:'paid',recurringCents:10000,recurringFrom:'2026-12-10'},
  {state:'paid',recurringCents:2000,recurringFrom:'2026-12-10',operatorId:'op'},
  {state:'paid',amountCents:999999},
  {state:'paid',recurringCents:900,recurringFrom:'2027-01-10'},
  {state:'pending',recurringCents:900,recurringFrom:'2026-12-10'}
 ],'2026-12-10'),{base:50000,students:10000,operators:2000,total:62000});
});

test('boleto único por parceiro e vencimento, com baixa reconciliada no Asaas',async t=>{
 const db=financeFixture(),uid='parceiro_boleto',due='2026-12-10',partner='se7EjaPartners/'+uid;
 db.data.set(partner,{active:true,state:'active',commercialBillingEnabled:true,commercialNextDue:due,planId:'plano_atualizado',monthlyCents:50000,
  licenseEndsAt:'2026-12-10T03:00:00.000Z',businessProfile:{taxId:'52998224725'}});
 db.data.set('se7EjaPartnerPlans/plano_atualizado',{monthlyCents:55000});
 db.data.set('se7EjaPartnerSlotOrders/new',{partnerId:uid,state:'paid',recurringCents:10000,recurringFrom:due});
 db.data.set('se7EjaPartnerSlotOrders/legacy',{partnerId:uid,state:'paid',amountCents:80000});
 for(const [name,value] of Object.entries({ASAAS_ENABLED:'true',ASAAS_CREATE_ENABLED:'true',ASAAS_API_KEY:'test',ASAAS_WEBHOOK_TOKEN:'test'})){
  const previous=process.env[name];process.env[name]=value;
  t.after(()=>{if(previous===undefined)delete process.env[name];else process.env[name]=previous;});
 }
 let payment,posts=0;
 t.mock.method(globalThis,'fetch',async(value,options)=>{
  const url=new URL(value);
  if(url.pathname==='/v3/customers')return Response.json({data:[{id:'cus_test',externalReference:'se7-partner:'+uid,cpfCnpj:'52998224725'}]});
  if(url.pathname==='/v3/payments'&&options.method==='POST'){
   posts++;
   const body=JSON.parse(options.body);
   assert.equal(body.value,650);assert.equal(body.dueDate,due);assert.equal(body.billingType,'BOLETO');
   payment={...body,id:'pay_test',status:'PENDING',bankSlipUrl:'https://asaas.com/b/pdf/test'};
   return Response.json(payment);
  }
  if(url.pathname==='/v3/payments/pay_test')return Response.json(payment);
  return Response.json({data:[payment]});
 });
 assert.equal(await issueMonthly(db,uid,due,'2026-12-09'),false);
 assert.equal(await issueMonthly(db,uid,due,due),true);
 await issueMonthly(db,uid,due,due);
 assert.equal(posts,1);
 assert.equal(db.data.get(partner).commercialNextDue,'2027-01-10');
 payment.status='CONFIRMED';
 await partnerMonthlyWebhook(db,{payment});
 const invoice=db.data.get('se7EjaPartnerMonthlyInvoices/'+uid+'_'+due);
 assert.equal(invoice.state,'paid');
 assert.equal(invoice.amountCents,65000);
 assert.equal(db.data.get(partner).commercialPaidDue,due);
 assert.equal(db.data.get(partner).licenseEndsAt,'2027-01-11T02:59:59.000Z');
});
