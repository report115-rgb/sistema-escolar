import {partnerPlanValues,readPartnerPlan} from './eja-partner-plan-values.mjs';
import {billingToday,firstDue} from './eja-partner-cycle.mjs';
import {planOperatorQuota,operatorCollection} from './eja-partner-operators.mjs';
import * as asaas from './asaas.mjs';
import {validId,validCPF} from './security.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const orders='se7EjaPartnerSlotOrders',partners='se7EjaPartners',prefix='se7-partner-slots:';
const now=()=>new Date().toISOString();
export function partnerPayerTaxId(value){const d=String(value||'').replace(/\D/g,'');if(d.length===11&&validCPF(d))return d;if(d.length===14&&!/^(\d)\1+$/.test(d)){const check=(n,weights)=>{const r=weights.reduce((a,w,i)=>a+Number(n[i])*w,0)%11;return r<2?0:11-r;};if(check(d,[5,4,3,2,9,8,7,6,5,4,3,2])===Number(d[12])&&check(d,[6,5,4,3,2,9,8,7,6,5,4,3,2])===Number(d[13]))return d;}fail(400,'Informe um CPF ou CNPJ válido para a cobrança.');}
const view=(id,o)=>({id,quantity:o.quantity,amountCents:o.amountCents,state:o.state,createdAt:o.createdAt,paidAt:o.paidAt||null});
export async function partnerBillingCustomer(p,uid,cpf){const key='se7-partner:'+uid;const found=await asaas.api('/customers?externalReference='+encodeURIComponent(key)+'&limit=10');const matches=(found.data||[]).filter(x=>!x.deleted&&x.externalReference===key);if(found.hasMore||matches.length>1)fail(409,'Cadastro financeiro duplicado. Contate o Master.');if(matches.length){if(String(matches[0].cpfCnpj||'').replace(/\D/g,'')!==cpf)fail(409,'CPF/CNPJ diferente do cadastro financeiro. Contate o Master.');return matches[0].id;}return (await asaas.api('/customers','POST',{name:p.name,email:p.email,cpfCnpj:cpf,externalReference:key,notificationDisabled:true})).id;}
async function settle(db,id,payment){
 const ref=db.collection(orders).doc(validId(id));
 return db.runTransaction(async tx=>{
  const snap=await tx.get(ref);
  if(!snap.exists)fail(404,'Compra não encontrada.');
  const o=snap.data();
  const pr=db.collection(partners).doc(o.partnerId),ps=await tx.get(pr);
  if(!ps.exists)fail(409,'Parceiro não encontrado.');
  if(payment.externalReference!==prefix+id||payment.customer!==o.customerId||payment.billingType!=='PIX'||
     asaas.cents(payment.value)!==o.amountCents||(o.paymentId&&o.paymentId!==payment.id))
   fail(409,'Cobrança divergente. Contate o financeiro.');
  const person=o.operatorId?db.collection(operatorCollection).doc(o.operatorId):null;
  const operator=person?(await tx.get(person)).data():null;
  const linked=operator?.partnerId===o.partnerId;
  if(o.state==='paid'){
   if(!asaas.paymentIsPaid(payment)){
    tx.update(ref,{review:true,reviewStatus:payment.status});
    if(person&&linked)tx.update(person,{billingReview:true});
   }
   return {...o,id};
  }
  const paid=!payment.deleted&&['RECEIVED','CONFIRMED'].includes(payment.status)&&!(payment.refunds||[]).some(r=>r.status==='DONE');
  const review=payment.deleted||['REFUNDED','REFUND_REQUESTED','REFUND_IN_PROGRESS','CHARGEBACK_REQUESTED','CHARGEBACK_DISPUTE'].includes(payment.status);
  const state=paid?'paid':review?'review':'pending';
  const patch={paymentId:payment.id,state,updatedAt:now()};
  if(paid){
   patch.paidAt=now();
   if(o.recurringCents)patch.recurringFrom=firstDue(billingToday());
   if(person){
    if(linked&&operator.enabled&&operator.orderId===id){
     const base=Math.max(Date.now(),Date.parse(operator.paidUntil)||0);
     tx.update(person,o.recurringCents?
      {recurringFrom:patch.recurringFrom,paidUntil:new Date(patch.recurringFrom+'T23:59:59-03:00').toISOString(),orderId:null}:
      {paidUntil:new Date(base+30*86400000).toISOString(),orderId:null});
    }else patch.review=true;
   }else{
    const capacity=ps.data().studentLimit;
    if(!Number.isSafeInteger(capacity)||!Number.isSafeInteger(capacity+o.quantity))fail(409,'Franquia inválida.');
    tx.update(pr,{studentLimit:capacity+o.quantity});
   }
  }else if(review&&person&&linked&&operator.orderId===id){
   tx.update(person,{orderId:null});
  }
  tx.update(ref,patch);
  return {...o,...patch,id};
 });
}
async function recover(db,id,o){let p;if(o.paymentId)p=await asaas.api('/payments/'+validId(o.paymentId));else{const list=await asaas.api('/payments?externalReference='+encodeURIComponent(prefix+id)+'&limit=10');const found=(list.data||[]).filter(x=>x.externalReference===prefix+id);if(list.hasMore||found.length>1)fail(409,'Cobranças duplicadas. Contate o financeiro.');if(!found.length)return view(id,o);p=found[0];}const result=await settle(db,id,p);const response=view(id,result);if(result.state==='pending'&&!p.deleted){const qr=await asaas.api('/payments/'+validId(p.id)+'/pixQrCode');response.pix={encodedImage:qr.encodedImage,payload:qr.payload,expirationDate:qr.expirationDate};}return response;}
export async function slotAction(db,b,u,access){
 if(!['master','parceiro'].includes(u.role)||u.operatorUid)fail(403,'Acesso restrito.');
 const uid=u.role==='parceiro'?u.uid:validId(b.partnerId),pr=db.collection(partners).doc(uid);
 if(b.action==='eja-partner-slots-history'){
  const docs=await db.collection(orders).where('partnerId','==',uid).get();
  return {rows:docs.docs.filter(d=>!d.data().operatorId).map(d=>view(d.id,d.data())).sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).slice(0,100)};
 }
 if(u.role!=='parceiro')fail(403,'Compra exclusiva do parceiro.');
 const id=validId(b.requestId),ref=db.collection(orders).doc(id);
 if(b.action==='eja-partner-slots-status'){
  const o=(await ref.get()).data();
  if(!o||o.partnerId!==uid)fail(404,'Compra não encontrada.');
  return recover(db,id,o);
 }
 if(b.action!=='eja-partner-slots-buy')fail(400,'Operação inválida.');
 if(!asaas.config().configured||!asaas.config().creationEnabled||!asaas.config().enabled)fail(503,'Emissão Pix indisponível.');
 const operatorId=b.operatorId===undefined?null:validId(b.operatorId);
 const quantity=operatorId?1:Number(b.quantity);
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>1000)fail(400,'Escolha de 1 a 1000 vagas.');
 const cpf=partnerPayerTaxId(b.cpfCnpj);
 const reservation=await db.runTransaction(async tx=>{
  const [account,existing]=await Promise.all([tx.get(pr),tx.get(ref)]);
  const p=account.data();
  if(p?.isDemo===true||access(p)!=='active')fail(403,'Emissão real indisponível para esta conta.');
  if(existing.exists){
   const old=existing.data();
   if(old.partnerId!==uid||old.quantity!==quantity||(old.operatorId||null)!==operatorId)fail(409,'Solicitação divergente.');
   return {order:old,id,created:false};
  }
  const plan=await readPartnerPlan(db,p,tx);
  let unitPrice=partnerPlanValues(p,plan).extraCents,person;
  const consolidated=p.commercialBillingEnabled===true;
  if(consolidated&&!operatorId){
   unitPrice=plan?.studentAdmissionCents;
   if(unitPrice!==b.expectedUnitCents)fail(409,'O preço da adesão mudou. Atualize a página.');
  }
  if(operatorId){
   person=db.collection(operatorCollection).doc(operatorId);
   const operator=(await tx.get(person)).data();
   if(operator?.partnerId!==uid||!operator.enabled||operator.slot<=planOperatorQuota(p,plan))fail(404,'Usuário extra não encontrado.');
   if(operator.recurringFrom)fail(409,'Este acesso já integra a mensalidade consolidada.');
   if(operator.billingReview)fail(409,'A cobrança deste usuário está em análise no financeiro.');
   if(operator.orderId){
    const previous=(await tx.get(db.collection(orders).doc(operator.orderId))).data();
    if(!previous||previous.partnerId!==uid||previous.operatorId!==operatorId)fail(409,'Cobrança pendente divergente.');
    return {order:previous,id:operator.orderId,created:false};
   }
   unitPrice=consolidated?plan?.operatorAdmissionCents:plan?.operatorMonthlyCents;
   if(unitPrice!==b.operatorMonthlyCents)fail(409,'O valor da mensalidade mudou. Atualize a lista de usuários.');
  }else{
   if(!Number.isSafeInteger(p.studentLimit))fail(409,'Plano sem franquia configurada.');
   if(b.expectedUnitCents!==undefined&&unitPrice!==b.expectedUnitCents)fail(409,'O preço da vaga mudou. Atualize a página.');
  }
  if(!Number.isSafeInteger(unitPrice)||unitPrice<1)fail(409,'Plano sem preço adicional configurado.');
  const amountCents=quantity*unitPrice;
  if(!Number.isSafeInteger(amountCents)||amountCents>10000000)fail(400,'Valor da compra acima do limite.');
  const order={partnerId:uid,quantity,amountCents,state:'reserved',createdAt:now(),...(operatorId?{operatorId}:{}),...(consolidated?{recurringCents:Math.round(unitPrice/2)*quantity}:{})};
  tx.create(ref,order);
  if(person)tx.update(person,{orderId:id});
  return {order,id,created:true};
 });
 if(!reservation.created)return recover(db,reservation.id,reservation.order);
 const o=reservation.order;
 try{
  const p=(await pr.get()).data();
  const customerId=await partnerBillingCustomer(p,uid,cpf);
  await ref.update({customerId,state:'sending'});
  const dueDate=new Date(Date.now()+86400000).toISOString().slice(0,10);
  const description=operatorId?(o.recurringCents?'SE7 - Adesão de usuário adicional EJA':'SE7 - Mensalidade de usuário adicional EJA'):'SE7 - '+quantity+' vagas adicionais EJA';
  const payment=await asaas.api('/payments','POST',{customer:customerId,billingType:'PIX',value:o.amountCents/100,dueDate,description,externalReference:prefix+id});
  await settle(db,id,payment);
  return recover(db,id,{...o,customerId,paymentId:payment.id});
 }catch(e){
  await db.runTransaction(async tx=>{
   const current=(await tx.get(ref)).data();
   if(current?.state!=='reserved'&&!(e.definitive&&current?.state==='sending'))return;
   const person=operatorId?db.collection(operatorCollection).doc(operatorId):null;
   const operator=person?(await tx.get(person)).data():null;
   tx.update(ref,{state:'review'});
   if(operator?.orderId===id)tx.update(person,{orderId:null});
  });
  throw e;
 }
}
export async function partnerSlotsWebhook(db,b){const p=b?.payment;if(typeof p?.externalReference!=='string'||!p.externalReference.startsWith(prefix))return false;const id=validId(p.externalReference.slice(prefix.length));const ref=db.collection(orders).doc(id);if(!(await ref.get()).exists)return false;const verified=await asaas.api('/payments/'+validId(p.id));await settle(db,id,verified);return true;}
