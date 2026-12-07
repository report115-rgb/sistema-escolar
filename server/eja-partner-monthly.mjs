import {partnerPlanValues,readPartnerPlan,expiredTrial,trialGraceMs} from './eja-partner-plan-values.mjs';
import {billingToday,firstDue,followingDue} from './eja-partner-cycle.mjs';
import * as asaas from './asaas.mjs';
import {validId} from './security.mjs';
import {partnerBillingCustomer,partnerPayerTaxId} from './eja-partner-slots.mjs';

const partners='se7EjaPartners',invoices='se7EjaPartnerMonthlyInvoices',prefix='se7-partner-monthly:';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
export function monthlyTotals(base,rows,due){
 const totals={base,students:0,operators:0};
 for(const row of rows){
  if(row.state!=='paid'||row.review||!row.recurringCents||!row.recurringFrom||row.recurringFrom>due)continue;
  totals[row.operatorId?'operators':'students']+=row.recurringCents;
 }
 return {...totals,total:totals.base+totals.students+totals.operators};
}
const invoiceId=(uid,due)=>uid+'_'+due;
const safeUrl=value=>{try{const url=new URL(value);return url.protocol==='https:'&&(url.hostname==='asaas.com'||url.hostname.endsWith('.asaas.com'))?url.href:'';}catch{return '';}};

export async function monthlyAction(db,b,u){
 if(b.action==='eja-partner-monthly-first')return firstTrialInvoice(db,b,u);
 if(b.action==='eja-partner-monthly-list'){
  if(!['master','parceiro'].includes(u.role)||u.operatorUid)fail(403,'Consulta restrita.');
  const uid=u.role==='master'?validId(b.id):u.uid;
  const rows=await db.collection(invoices).where('partnerId','==',uid).get();
  return {rows:rows.docs.map(d=>d.data()).sort((a,b)=>b.due.localeCompare(a.due)).slice(0,24)
   .map(({due,amountCents,totals,state,url})=>({due,amountCents,totals,state,url:safeUrl(url)}))};
 }
 if(u.role!=='master'||b.action!=='eja-partner-monthly-toggle'||typeof b.enabled!=='boolean')fail(403,'Operação exclusiva do Master.');
 const ref=db.collection(partners).doc(validId(b.id));
 return db.runTransaction(async tx=>{
  const account=(await tx.get(ref)).data();
  if(!account||account.isDemo)fail(404,'Parceiro comercial não encontrado.');
  if(b.enabled){
   const asaasConfig=asaas.config();
   if(!asaasConfig.enabled||!asaasConfig.configured||!asaasConfig.creationEnabled)
    fail(503,'A emissão de cobranças no Asaas central precisa estar ativa.');
   const {monthlyCents}=partnerPlanValues(account,await readPartnerPlan(db,account,tx));
   if(account.active!==true||account.state!=='active'||!Number.isSafeInteger(monthlyCents)||monthlyCents<1)
    fail(409,'Vincule um plano ativo com mensalidade ao parceiro.');
   partnerPayerTaxId(account.businessProfile?.taxId);
  }
  const today=billingToday(),paidThrough=Date.parse(account.licenseEndsAt)>Date.now()?billingToday(new Date(account.licenseEndsAt)):today;
  const nextDue=b.enabled?(account.commercialNextDue||firstDue(paidThrough>today?paidThrough:today)):null;
  tx.update(ref,{commercialNextDue:nextDue,commercialBillingEnabled:b.enabled,commercialBillingIssue:null,commercialBillingUpdatedBy:u.uid});
  return {nextDue};
 });
}

async function firstTrialInvoice(db,b,u){
 if(u.role!=='parceiro'||u.operatorUid)fail(403,'Pagamento exclusivo do titular.');
 const pr=db.collection(partners).doc(u.uid);
 const account=(await pr.get()).data();
 if(!account?.active||account.isDemo||!expiredTrial(account))fail(403,'Contratação indisponível.');
 const firstId=u.uid+'_adesao_'+Date.parse(account.trialEndsAt);
 const ref=db.collection(invoices).doc(firstId);
 const publicInvoice=row=>({state:row?.state||null,url:safeUrl(row?.url),due:row?.due||null,amountCents:row?.amountCents??null});
 if(b.emit!==true)return publicInvoice((await ref.get()).data());
 const cfg=asaas.config();
 if(!cfg.enabled||!cfg.configured||!cfg.creationEnabled)fail(503,'Emissão temporariamente indisponível.');
 const row=await db.runTransaction(async tx=>{
  const [fresh,existing]=await Promise.all([tx.get(pr),tx.get(ref)]);
  const p=fresh.data();
  if(!p?.active||p.isDemo||!expiredTrial(p)||p.trialEndsAt!==account.trialEndsAt||!p.requestedPlanId)fail(409,'Escolha um plano antes de gerar o boleto.');
  if(existing.exists)return existing.data();
  const selected=(await tx.get(db.collection('se7EjaPartnerPlans').doc(validId(p.requestedPlanId)))).data();
  if(selected?.active!==true||!Number.isSafeInteger(selected.monthlyCents)||selected.monthlyCents<1||
     !Number.isInteger(selected.days)||selected.days<1||!Number.isSafeInteger(selected.studentLimit)||
     !['both','modular','prova-unica'].includes(selected.mode))fail(409,'Plano indisponível para contratação.');
  const days=billingToday(new Date(Date.parse(p.trialEndsAt)+trialGraceMs)),today=billingToday();
  const tax=partnerPayerTaxId(p.businessProfile?.taxId||b.taxId);
  const record={kind:'trial-first',trialEndsAt:p.trialEndsAt,partnerId:u.uid,due:days>today?days:today,amountCents:selected.monthlyCents,
   totals:monthlyTotals(selected.monthlyCents,[],today),state:'reserved',tax,planId:p.requestedPlanId,plan:selected.name,
   planDays:selected.days,mode:selected.mode,studentLimit:selected.studentLimit,extraCents:selected.extraCents??null};
  tx.create(ref,record);
  tx.update(pr,{trialInvoiceId:firstId,trialStudentBlockAt:Date.parse(p.trialEndsAt)+trialGraceMs});
  return record;
 });
 if(row.state==='reserved'){
  const customerId=await partnerBillingCustomer(account,u.uid,row.tax);
  const claimed=await db.runTransaction(async tx=>{
   const [live,owner]=await Promise.all([tx.get(ref),tx.get(pr)]);
   if(live.data()?.state!=='reserved'||owner.data()?.trialInvoiceId!==firstId||owner.data()?.state!=='trial')return false;
   tx.update(ref,{state:'sending',customerId});
   return true;
  });
  if(claimed){
   const value=await asaas.api('/payments','POST',{customer:customerId,billingType:'BOLETO',value:row.amountCents/100,
    dueDate:row.due,externalReference:prefix+firstId,description:'SE7 EJA | Primeira mensalidade — '+row.plan});
   await reconcile(db,firstId,value);
  }
 }else if(row.state==='sending'){
  const page=await asaas.api('/payments?externalReference='+encodeURIComponent(prefix+firstId)+'&limit=2');
  const matches=(page.data||[]).filter(p=>p.externalReference===prefix+firstId);
  if(page.hasMore||matches.length>1)fail(409,'Há cobranças duplicadas no Asaas.');
  if(matches.length===1)await reconcile(db,firstId,matches[0]);
 }else if(row.paymentId&&['issued','overdue'].includes(row.state)){
  await reconcile(db,firstId,await asaas.api('/payments/'+validId(row.paymentId)));
 }
 return publicInvoice((await ref.get()).data());
}

async function reconcile(db,id,payment){
 const ref=db.collection(invoices).doc(id);
 await db.runTransaction(async tx=>{
  const row=(await tx.get(ref)).data();
  if(!row)fail(404,'Mensalidade não encontrada.');
  if(payment.externalReference!==prefix+id||payment.customer!==row.customerId||payment.billingType!=='BOLETO'||
    payment.dueDate!==row.due||asaas.cents(payment.originalValue??payment.value)!==row.amountCents||
    (row.paymentId&&row.paymentId!==payment.id))fail(409,'Mensalidade divergente no Asaas.');
  const partnerRef=db.collection(partners).doc(row.partnerId),p=(await tx.get(partnerRef)).data();
  if(!p)fail(404,'Parceiro não encontrado.');
  const paid=asaas.paymentIsPaid(payment),providerStatus=String(payment.status||'');
  const reversed=payment.deleted||/REFUND|CHARGEBACK/.test(providerStatus);
  const activateTrial=row.kind==='trial-first'&&paid&&p.active&&p.state==='trial'&&p.trialEndsAt===row.trialEndsAt&&p.trialInvoiceId===id&&p.requestedPlanId===row.planId;
  const trialUsed=activateTrial?(Number.isSafeInteger(p.usedSlots)?p.usedSlots:(await tx.get(db.collection('students').where('partnerId','==',row.partnerId))).size):0;
  tx.update(ref,{paymentId:payment.id,state:paid?'paid':reversed?'review':providerStatus==='OVERDUE'?'overdue':'issued',url:safeUrl(payment.bankSlipUrl||payment.invoiceUrl)});
  if(row.kind==='trial-first'){
   if(activateTrial){
    const at=new Date().toISOString(),licenseEndsAt=new Date(Date.now()+row.planDays*86400000).toISOString();
    tx.update(partnerRef,{state:'active',planId:row.planId,plan:row.plan,monthlyCents:row.amountCents,mode:row.mode,extraCents:row.extraCents,
     studentLimit:row.studentLimit,usedSlots:trialUsed,licenseEndsAt,trialEndsAt:null,trialStudentBlockAt:null,requestedPlanId:null,requestedPlanName:null,requestedPlanAt:null,
     ...(!p.businessProfile?.taxId?{businessProfile:{...(p.businessProfile||{}),taxId:row.tax}}:{}),
     commercialBillingEnabled:true,commercialNextDue:firstDue(billingToday(new Date(licenseEndsAt)))});
    tx.set(partnerRef.collection('licenseEvents').doc(id),{at,kind:'first-payment',plan:row.plan,monthlyCents:row.amountCents,licenseEndsAt});
   }
   return;
  }
  const patch={};
  if(p.commercialNextDue===row.due)Object.assign(patch,{commercialNextDue:followingDue(row.due),commercialBillingIssue:null});
  if(paid&&row.state!=='paid'&&p.commercialBillingEnabled&&p.active&&p.state==='active'){
   if(!p.commercialPaidDue||p.commercialPaidDue<row.due)patch.commercialPaidDue=row.due;
   const expires=followingDue(row.due)+'T23:59:59-03:00';
   if((Date.parse(p.licenseEndsAt)||0)<Date.parse(expires))patch.licenseEndsAt=new Date(expires).toISOString();
  }
  if(Object.keys(patch).length)tx.update(partnerRef,patch);
 });
}

export async function issueMonthly(db,uid,due,today){
 const id=invoiceId(uid,due),ref=db.collection(invoices).doc(id),pr=db.collection(partners).doc(uid);
 let row=(await ref.get()).data();
 if(!row){
  if(due!==today)return false;
  row=await db.runTransaction(async tx=>{
   const [previous,account,orders]=await Promise.all([
    tx.get(ref),tx.get(pr),tx.get(db.collection('se7EjaPartnerSlotOrders').where('partnerId','==',uid))
   ]);
   if(previous.exists)return previous.data();
   const partner=account.data();
   if(!partner?.commercialBillingEnabled||partner.commercialNextDue!==due||partner.isDemo||!partner.active||partner.state!=='active')return null;
   const slots=orders.docs.map(doc=>doc.data());
   const eligible=await Promise.all(slots.map(async order=>{
    if(!order.operatorId||!order.recurringCents)return order;
    const user=(await tx.get(db.collection('se7EjaPartnerOperators').doc(order.operatorId))).data();
    return user?.enabled&&user.partnerId===uid?order:null;
   }));
   const {monthlyCents}=partnerPlanValues(partner,await readPartnerPlan(db,partner,tx));
   if(!Number.isSafeInteger(monthlyCents)||monthlyCents<1)fail(409,'Mensalidade do plano indisponível.');
   const totals=monthlyTotals(monthlyCents,eligible.filter(Boolean),due);
   if(!Number.isSafeInteger(totals.total)||totals.total<1||totals.total>10000000)fail(409,'Valor da mensalidade inválido.');
   const tax=partnerPayerTaxId(partner.businessProfile?.taxId);
   const next={partnerId:uid,due,totals,amountCents:totals.total,state:'reserved',tax};
   tx.create(ref,next);
   return next;
  });
 }
 if(!row)return false;
 if(row.state==='reserved'){
  const account=(await pr.get()).data();
  if(due!==today||!account?.commercialBillingEnabled||account.commercialNextDue!==due||!account.active||account.state!=='active')return false;
  const customerId=await partnerBillingCustomer(account,uid,row.tax);
  const claimed=await db.runTransaction(async tx=>{
   const [fresh,owner]=await Promise.all([tx.get(ref),tx.get(pr)]);
   if(fresh.data()?.state!=='reserved'||!owner.data()?.commercialBillingEnabled||owner.data().commercialNextDue!==due||!owner.data().active||owner.data().state!=='active')return false;
   tx.update(ref,{state:'sending',customerId});
   return true;
  });
  if(claimed){
   const value=await asaas.api('/payments','POST',{customer:customerId,billingType:'BOLETO',value:row.amountCents/100,
    dueDate:due,externalReference:prefix+id,
    description:'SE7 EJA | Plano R$ '+(row.totals.base/100).toFixed(2)+' | Vagas R$ '+(row.totals.students/100).toFixed(2)+' | Usuários R$ '+(row.totals.operators/100).toFixed(2)});
   await reconcile(db,id,value);
   return true;
  }
 }
 const page=await asaas.api('/payments?externalReference='+encodeURIComponent(prefix+id)+'&limit=2');
 const matches=(page.data||[]).filter(p=>p.externalReference===prefix+id);
 if(page.hasMore||matches.length>1)fail(409,'Há cobranças duplicadas no Asaas.');
 if(matches.length!==1)return false;
 await reconcile(db,id,matches[0]);
 return true;
}

export async function runMonthlyBilling(db,now=new Date()){
 const cfg=asaas.config();
 if(!cfg.enabled||!cfg.configured||!cfg.creationEnabled)return {issued:0,reason:'Asaas indisponível para emissão.'};
 const today=billingToday(now);
 const candidates=await db.collection(partners).where('commercialNextDue','<=',today).where('commercialNextDue','>=','2000-01-01').limit(100).get();
 const results=await Promise.allSettled(candidates.docs.map(async doc=>{
  const due=doc.data().commercialNextDue;
  const issued=await issueMonthly(db,doc.id,due,today).catch(()=>false);
  if(!issued&&due<today)await db.runTransaction(async tx=>{
   const account=(await tx.get(doc.ref)).data();
   if(account?.commercialNextDue===due)tx.update(doc.ref,{commercialNextDue:firstDue(today),commercialBillingIssue:due});
  });
  return issued;
 }));
 return {issued:results.filter(r=>r.status==='fulfilled'&&r.value).length,pending:results.filter(r=>r.status==='rejected'||!r.value).length};
}

export async function partnerMonthlyWebhook(db,event){
 const p=event?.payment;
 if(typeof p?.externalReference!=='string'||!p.externalReference.startsWith(prefix))return false;
 const id=validId(p.externalReference.slice(prefix.length));
 if(!(await db.collection(invoices).doc(id).get()).exists)return false;
 await reconcile(db,id,await asaas.api('/payments/'+validId(p.id)));
 return true;
}
