import {readPartnerPlan,trialActive,trialPlan} from './eja-partner-plan-values.mjs';
import {followingDue,billingToday} from './eja-partner-cycle.mjs';
import {randomUUID} from 'node:crypto';
import {validId,password} from './security.mjs';

export const operatorCollection='se7EjaPartnerOperators';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const operations=new Set(['eja-partner-dashboard','eja-partner-student','eja-partner-maintenance-status']);
export const operatorOperationAllowed=action=>operations.has(action);
export const includedOperators=mode=>({both:4,modular:3,'prova-unica':2})[mode]||0;

export const planOperatorQuota=(partner,plan)=>Number.isSafeInteger(plan?.operatorLimit)&&plan.operatorLimit>=0
 ?plan.operatorLimit:includedOperators(partner.mode);

export function operatorEnabled(operator,partner,now=Date.now(),plan){

 return operator?.enabled===true&&
  (operator.slot<=planOperatorQuota(partner,plan)||(!operator.billingReview&&(Date.parse(operator.paidUntil)>now||
   (partner.commercialBillingEnabled&&operator.recurringFrom&&partner.commercialPaidDue>=operator.recurringFrom&&followingDue(partner.commercialPaidDue)>=billingToday(new Date(now))))));
}

export async function operatorAction(db,auth,b,u,partnerAccess){
 if(u.role!=='parceiro'||u.operatorUid)fail(403,'Gestão exclusiva do titular da conta.');
 const partnerRef=db.collection('se7EjaPartners').doc(u.uid),operators=db.collection(operatorCollection);
 const p=(await partnerRef.get()).data();
 if(!p||p.isDemo||!['trial','active'].includes(partnerAccess(p)))fail(403,'Gestão disponível para parceiros com plano ativo.');
 const trial=trialActive(p);
 const scoped=operators.where('partnerId','==',u.uid);
 if(b.action==='eja-partner-operators-list'){
  const [rows,plan]=await Promise.all([scoped.get(),trial?trialPlan(db):readPartnerPlan(db,p)]);
  const quota=planOperatorQuota(p,plan);
  return {included:quota,trial,consolidated:!trial&&p.commercialBillingEnabled===true,monthlyCents:trial?null:(p.commercialBillingEnabled?plan?.operatorAdmissionCents:plan?.operatorMonthlyCents)||null,rows:rows.docs
   .filter(d=>d.data().enabled).map(d=>{
    const row=d.data();
    return {id:d.id,name:row.name,email:row.email,slot:row.slot,extra:row.slot>quota,
     active:trial?row.slot<=quota:operatorEnabled(row,p,Date.now(),plan),recurring:!!row.recurringFrom,paidUntil:row.paidUntil||null,orderId:row.orderId||null};
   }).sort((a,b)=>a.slot-b.slot)};
 }
 if(b.action==='eja-partner-operators-remove'){
  await db.runTransaction(async tx=>{
   const ref=operators.doc(validId(b.id)),row=await tx.get(ref);
   if(row.data()?.partnerId!==u.uid)fail(404,'Usuário não encontrado.');
   if(row.data().orderId)fail(409,'Resolva o Pix pendente antes de remover este usuário.');
   tx.update(ref,{enabled:false});
   tx.update(partnerRef,{operatorsUpdatedAt:new Date().toISOString()});
  });
  return {ok:true};
 }
 if(b.action!=='eja-partner-operators-create')fail(400,'Operação inválida.');
 const name=String(b.name||'').trim(),email=String(b.email||'').trim().toLowerCase();
 if(name.length<3||name.length>120||email.length>200||!/^\S+@\S+\.\S+$/.test(email))fail(400,'Informe nome e e-mail válidos.');
 password(b.password);
 const uid='parceiro_operador_'+randomUUID();
 try{await auth.createUser({uid,email,password:b.password,displayName:name});}
 catch(error){if(error.code==='auth/email-already-exists')fail(409,'Este e-mail já tem um cadastro.');throw error;}
 try{
  return await db.runTransaction(async tx=>{
   const [account,current]=await Promise.all([tx.get(partnerRef),tx.get(scoped)]);
   const partner=account.data();
   if(!partner||partner.isDemo||!['trial','active'].includes(partnerAccess(partner)))fail(403,'Plano indisponível.');
   const used=new Set(current.docs.filter(d=>d.data().enabled).map(d=>d.data().slot));
   const slot=Array.from({length:100},(_,i)=>i+1).find(i=>!used.has(i));
   if(!slot)fail(409,'Limite de usuários atingido.');
   const trial=trialActive(partner);
   const plan=trial?await trialPlan(db,tx):await readPartnerPlan(db,partner,tx);
   const requiresPayment=slot>planOperatorQuota(partner,plan);
   if(trial&&requiresPayment)fail(409,'Limite de usuários da demonstração atingido.');
   if(requiresPayment&&!((partner.commercialBillingEnabled?plan?.operatorAdmissionCents:plan?.operatorMonthlyCents)>0))
    fail(409,'O valor do usuário adicional ainda não foi definido no plano.');
   tx.create(operators.doc(uid),{partnerId:u.uid,name,email,slot,enabled:true,createdAt:new Date().toISOString()});
   tx.update(partnerRef,{operatorsUpdatedAt:new Date().toISOString()});
   return {ok:true,requiresPayment};
  });
 }catch(error){await auth.deleteUser(uid).catch(()=>{});throw error;}
}
