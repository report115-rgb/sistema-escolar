export function partnerPlanRef(db,partner){
 const id=partner?.planId;
 return typeof id==='string'&&/^[-A-Za-z0-9_.:]{1,128}$/.test(id)?db.collection('se7EjaPartnerPlans').doc(id):null;
}

export function partnerPlanValues(partner,plan){
 return {
  plan:plan?.name||partner.plan||'',
  monthlyCents:Number.isSafeInteger(plan?.monthlyCents)?plan.monthlyCents:partner.monthlyCents??null,
  extraCents:Number.isSafeInteger(plan?.extraCents)?plan.extraCents:partner.extraCents??null
 };
}

export async function readPartnerPlan(db,partner,transaction){
 const ref=partnerPlanRef(db,partner);
 return ref?(await (transaction?transaction.get(ref):ref.get())).data():undefined;
}

export function trialActive(profile,now=Date.now()){
 return profile?.active===true&&profile.state==='trial'&&Date.parse(profile.trialEndsAt)>now;
}

export async function trialPlan(db,transaction){
 const ref=db.collection('se7EjaPartnerPlans').doc('se7-completo');
 const plan=(await (transaction?transaction.get(ref):ref.get())).data();
 return {name:plan?.name||'SE7 — Completo',mode:'both',studentLimit:plan?.studentLimit||50,operatorLimit:plan?.operatorLimit??4};
}

export const trialGraceMs=7*86400000;
export const expiredTrial=(profile,now=Date.now())=>profile?.state==='trial'&&
 Number.isFinite(Date.parse(profile.trialEndsAt))&&Date.parse(profile.trialEndsAt)<=now;
export const studentBlockedMessage='Seu acesso foi bloqueado. Entre em contato com a instituição.';
export async function assertTrialStudentAccess(db,student,now=Date.now()){
 if(!student?.partnerId)return;
 const profile=(await db.collection('se7EjaPartners').doc(student.partnerId).get()).data();
 const endedAt=Date.parse(profile?.trialEndsAt);
 if((profile?.state==='trial'||profile?.state==='suspended')&&!profile.isDemo&&Number.isFinite(endedAt)&&now>=endedAt+trialGraceMs)
  throw Object.assign(new Error(studentBlockedMessage),{status:403});
}
