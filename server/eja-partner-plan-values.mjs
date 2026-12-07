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
