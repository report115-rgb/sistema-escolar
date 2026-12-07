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
