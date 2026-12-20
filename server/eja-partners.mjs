import {studentModularAccess} from './eja-modular-student.mjs';
import {partnerEnrollmentProgress} from '../assets/se7-operational-model.js';
import {partnerPlanValues,readPartnerPlan,trialActive,trialPlan,expiredTrial,trialGraceMs} from './eja-partner-plan-values.mjs';
import {monthlyAction} from './eja-partner-monthly.mjs';
import {operatorAction,operatorCollection,operatorEnabled,operatorOperationAllowed} from './eja-partner-operators.mjs';
import {assertPartnerAvailable,maintenanceAction} from './eja-partner-maintenance.mjs';
import {integrationAction,partnerChargeAction,partnerPaymentSchedule} from './eja-partner-asaas.mjs';
import {partnerPayerTaxId,slotAction} from './eja-partner-slots.mjs';
import {createHash,randomBytes,randomUUID} from 'node:crypto';
import {validId,password} from './security.mjs';
const collection='se7EjaPartners';
const demoId='parceiro_se7_homologacao';
async function seedDemo(db,auth,actor){
 const ref=db.collection(collection).doc(demoId),marker=db.collection('se7EjaPartnerSettings').doc('demo-seeded-v1');
 if((await marker.get()).exists)return;
 try{await auth.getUser(demoId);}catch(e){if(e.code!=='auth/user-not-found')throw e;try{await auth.createUser({uid:demoId,email:'se7-parceiro-homologacao@example.invalid',password:randomUUID()+randomUUID(),displayName:'SE7 — Parceiro de Teste'});}catch(e){if(e.code!=='auth/uid-already-exists')throw e;}}
 await db.runTransaction(async tx=>{const [m,p]=await Promise.all([tx.get(marker),tx.get(ref)]);if(m.exists)return;if(p.exists){tx.create(marker,{at:new Date().toISOString()});return;}const at=new Date().toISOString();tx.create(ref,{name:'SE7 — Parceiro de Teste',email:'se7-parceiro-homologacao@example.invalid',isDemo:true,active:true,state:'active',planId:'se7-completo',plan:'SE7 — Completo',monthlyCents:59900,mode:'both',extraCents:1500,studentLimit:50,usedSlots:50,licenseEndsAt:new Date(Date.now()+30*86400000).toISOString(),createdAt:at,createdBy:actor});for(let i=1;i<=50;i++){const mode=i%2?'prova-unica':'modular';tx.create(ref.collection('demoStudents').doc('demo-'+i),{name:'Aluno demonstrativo '+String(i).padStart(2,'0'),mode,status:i<=10?'Concluído':'Ativo',enrollmentDate:at.slice(0,10)});}tx.create(marker,{at});});
}
const defaults=[{id:'se7-prova-unica',name:'SE7 — Prova Única',mode:'prova-unica',studentLimit:20,monthlyCents:29900,extraCents:2000,days:30,active:true},{id:'se7-modular',name:'SE7 — Modular',mode:'modular',studentLimit:30,monthlyCents:39900,extraCents:2000,days:30,active:true},{id:'se7-completo',name:'SE7 — Completo',mode:'both',studentLimit:50,monthlyCents:59900,extraCents:1500,days:30,active:true}];
async function seedPlans(db,plans){await db.runTransaction(async tx=>{const refs=defaults.map(p=>plans.doc(p.id));const docs=await Promise.all(refs.map(r=>tx.get(r)));for(let i=0;i<docs.length;i++)if(!docs[i].exists){const {id,...p}=defaults[i];tx.create(refs[i],p);}});}
function quota(p,used){const capacity=Number.isSafeInteger(p.studentLimit)?p.studentLimit:null;return {capacity,used,remaining:capacity===null?null:Math.max(0,capacity-used),mode:p.mode||'both',extraCents:p.extraCents??null};}
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function partnerAccess(profile,now=Date.now()){
 if(!profile||profile.active!==true)return 'suspended';
 if(profile.state==='active')return !profile.licenseEndsAt||(Number.isFinite(Date.parse(profile.licenseEndsAt))&&Date.parse(profile.licenseEndsAt)>now)?'active':'expired';
 if(trialActive(profile,now))return 'trial';
 return 'expired';
}
export async function partnerIdentity(db,user){
 if(user.uid.startsWith('parceiro_operador_')){
  const membership=(await db.collection(operatorCollection).doc(user.uid).get()).data();
  if(!membership?.enabled)fail(403,'Acesso do colaborador desativado.');
  const profile=(await db.collection(collection).doc(validId(membership.partnerId)).get()).data();
  const trial=trialActive(profile);
  const plan=trial?await trialPlan(db):await readPartnerPlan(db,profile);
  if(!profile||profile.isDemo||!['trial','active'].includes(partnerAccess(profile))||
    (trial?membership.slot>plan.operatorLimit:!operatorEnabled(membership,profile,Date.now(),plan)))fail(403,'Acesso do colaborador indisponível. Procure o titular.');
  return {...user,uid:membership.partnerId,operatorUid:user.uid,role:'parceiro',profile};
 }
 const profile=(await db.collection(collection).doc(user.uid).get()).data();
 if(!profile)fail(403,'Parceiro não cadastrado.');
 return {...user,role:'parceiro',profile};
}
function view(id,p){return {id,name:p.name,email:p.email,registrationSource:p.registrationSource||null,createdAt:p.createdAt||null,state:partnerAccess(p),trialEndsAt:p.trialEndsAt||null,plan:p.plan||'',planId:p.planId||null,licenseEndsAt:p.licenseEndsAt||null,monthlyCents:p.monthlyCents??null,active:p.active===true,isDemo:p.isDemo===true,trialGatePreview:p.isDemo===true&&p.trialGatePreview===true,commercialBillingEnabled:p.commercialBillingEnabled===true,commercialNextDue:p.commercialNextDue||null,commercialBillingIssue:p.commercialBillingIssue||null,requestedPlanId:p.requestedPlanId||null,requestedPlanName:p.requestedPlanName||null};}
const invitationCollection='se7EjaPartnerInvitations';
const trialDuration=7*86400000;
const invitationHash=token=>createHash('sha256').update(token).digest('hex');

const institutionFields={companyName:160,tradeName:120,taxId:18,representative:120,contactEmail:200,phone:22,cep:9,street:160,number:20,complement:100,neighborhood:100,city:100,state:2};
function validateInstitutionLogo(logo){
  if(typeof logo!=='string'||logo.length>10000||logo&&!/^data:image\/webp;base64,[A-Za-z0-9+/]+={0,2}$/.test(logo))
   fail(400,'Selecione uma imagem válida para a logomarca.');
  if(logo){
   const bytes=Buffer.from(logo.slice('data:image/webp;base64,'.length),'base64');
   if(bytes.toString('ascii',0,4)!=='RIFF'||bytes.toString('ascii',8,12)!=='WEBP')
    fail(400,'Formato de imagem inválido.');
  }
 return logo;
}

export async function registerPartnerInvitation(db,auth,b){
 if(typeof b.token!=='string'||!/^[-_A-Za-z0-9]{43}$/.test(b.token))fail(404,'Convite inválido.');
 const inviteRef=db.collection(invitationCollection).doc(invitationHash(b.token));
 const check=invite=>{
  if(!invite||invite.usedAt||!Number.isFinite(invite.expiresAt)||invite.expiresAt<=Date.now())fail(410,'Convite expirado ou utilizado. Solicite uma nova ficha à SE7.');
 };
 check((await inviteRef.get()).data());
 const logo=validateInstitutionLogo(b.logo??'');
 const profile=Object.fromEntries(Object.entries(institutionFields).map(([key,size])=>[key,clean(b.profile?.[key],size)]));
 const email=clean(b.email,200).toLowerCase();
 if(profile.companyName.length<3||profile.representative.length<3||!/^\S+@\S+\.\S+$/.test(email))fail(400,'Informe a razão social, o responsável e um e-mail válido.');
 const phone=profile.phone.replace(/\D/g,'');
 if(!/^\d{10,11}$/.test(phone))fail(400,'Informe um telefone com DDD.');
 const tax=String(b.profile?.taxId||'').replace(/\D/g,'');
 if(tax.length!==14)fail(400,'Informe o CNPJ da instituição.');
 profile.taxId=partnerPayerTaxId(tax);
 profile.state=profile.state.toUpperCase();
 if(!/^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(profile.state)||!profile.city)fail(400,'Informe a cidade e a UF da instituição.');
 if(profile.contactEmail&&!/^\S+@\S+\.\S+$/.test(profile.contactEmail))fail(400,'E-mail de contato inválido.');
 profile.contactEmail=profile.contactEmail.toLowerCase()||email;
 password(b.password);
 const uid='parceiro_'+randomUUID(),partnerRef=db.collection(collection).doc(uid);
 try{await auth.createUser({uid,email,password:b.password,displayName:profile.tradeName||profile.companyName});}
 catch(error){if(error.code==='auth/email-already-exists')fail(409,'Este e-mail já possui cadastro. Use o login da SE7 ou fale com a instituição.');throw error;}
 try{
  await db.runTransaction(async tx=>{
   const [invite,duplicate]=await Promise.all([tx.get(inviteRef),tx.get(db.collection(collection).where('businessProfile.taxId','==',tax).limit(1))]);
   const record=invite.data();check(record);
   if(duplicate.size)fail(409,'Esta instituição já possui cadastro. Entre em contato com a SE7.');
   const now=Date.now(),ends=now+trialDuration;
   tx.create(partnerRef,{name:profile.tradeName||profile.companyName,email,businessProfile:profile,...(logo?{institutionLogo:logo,institutionLogoUpdatedAt:new Date(now).toISOString()}:{}),active:true,state:'trial',
    trialEndsAt:new Date(ends).toISOString(),trialStudentBlockAt:ends+trialGraceMs,createdAt:new Date(now).toISOString(),createdBy:record.createdBy,registrationSource:'invitation'});
   tx.update(inviteRef,{usedAt:now,partnerId:uid});
  });
 }catch(error){
  // In an ambiguous commit, verify the account before cleaning up the new login.
  const committed=await partnerRef.get().catch(()=>null);
  if(committed?.exists)return {ok:true};
  if(committed)await auth.deleteUser(uid).catch(()=>{});
  throw error;
 }
 return {ok:true};
}

function partnerLicenseStatus(account){
 const blocked=account?.active===true&&!account?.isDemo&&expiredTrial(account);
 return {blocked,simulate:account?.isDemo===true&&account.trialGatePreview===true,deadline:blocked?new Date(Date.parse(account.trialEndsAt)+trialGraceMs).toISOString():null,requestedPlanId:account?.requestedPlanId||null,requestedPlanName:account?.requestedPlanName||null,hasTaxId:!!account?.businessProfile?.taxId};
}

async function partnerDashboard(db,u,p){
  const catalogPlan=trialActive(p)?null:await readPartnerPlan(db,p);
  const trial=trialActive(p),complete=trial?await trialPlan(db):null;
  const values=trial?{plan:complete.name,monthlyCents:null,extraCents:null}:partnerPlanValues(p||{},catalogPlan);
  const profile={...view(u.uid,p||{}),...values,isOperator:!!u.operatorUid,institutionLogo:p?.institutionLogo||'',institutionName:p?.businessProfile?.tradeName||p?.businessProfile?.companyName||p?.name||''};
  if(!['trial','active'].includes(profile.state))return {profile,rows:[]};
  if(profile.state==='trial'||p.isDemo===true){
   const rows=await db.collection(collection).doc(u.uid).collection('demoStudents').get();
   return {profile:{...profile,...quota({...p,...values,...(trial?{mode:complete.mode,studentLimit:complete.studentLimit}: {})},trial?rows.size:p.usedSlots||0),...(trial?{operatorLimit:complete.operatorLimit,serverNow:Date.now()}:{})},rows:rows.docs.map(d=>({id:d.id,...d.data()}))};
  }
  const rows=await db.collection('students').where('partnerId','==',u.uid).limit(500).get();
  const courseIds=[...new Set(rows.docs.map(d=>d.data().courseId).filter(Boolean))];
  const courses=new Map(await Promise.all(courseIds.map(async id=>[id,(await db.collection('courses').doc(validId(id)).get()).data()])));
  const result=rows.docs.map(d=>{const s=d.data(),course=courses.get(s.courseId);return {id:d.id,name:s.fullname||'',courseId:s.courseId||'',mode:course?.ejaMode||'',courseName:course?.name||'',status:s.status||'',enrollmentDate:s.enrollmentDate||'',registeredAt:typeof s.createdAt==='string'?s.createdAt:'',academic:s.ejaResult?{approved:s.ejaResult.approved===true,grade:s.ejaResult.grade??null}:null,modularFinanceState:s.ejaModularFinanceState||'',progress:partnerEnrollmentProgress(s,course?.ejaMode,course?.nivel==='Supletivo'&&course?.ejaMode==='modular'&&course.ejaStage==='medio'&&studentModularAccess(s,{...course,id:s.courseId}).active)};});
  const capacity=quota({...p,...values},Number.isSafeInteger(p.usedSlots)?p.usedSlots:rows.size);
  if(p.commercialBillingEnabled)capacity.extraCents=catalogPlan?.studentAdmissionCents||null;
  return {profile:{...profile,...capacity},rows:result,rowsMayBeLimited:rows.size===500};
}

export async function partnerAction(db,auth,b,u){
 const action=b.action;
 if(action==='eja-partner-demo-trial-gate'){
  if(u.role!=='master'||typeof b.enabled!=='boolean')fail(403,'Simulação exclusiva do Master.');
  const ref=db.collection(collection).doc(validId(b.id));
  await db.runTransaction(async tx=>{
   const p=(await tx.get(ref)).data();
   if(p?.isDemo!==true)fail(403,'Simulação exclusiva do cadastro de teste.');
   tx.update(ref,{trialGatePreview:b.enabled});
  });
  return {ok:true};
 }
 if(u.operatorUid&&!operatorOperationAllowed(action))fail(403,'Operação exclusiva do titular da conta.');
 if(b.previewPartnerId!==undefined){if(u.role!=='master')fail(403,'Visualização exclusiva do Master.');if(!['eja-partner-maintenance-status','eja-partner-license-status','eja-partner-trial-plans','eja-partner-dashboard','eja-partner-student','eja-partner-license-history','eja-partner-slots-history','eja-partner-demo-expand','eja-partner-demo-add','eja-partner-demo-enroll','eja-partner-profile-get','eja-partner-profile-save','eja-partner-brand-save','eja-partner-pricing-get','eja-partner-pricing-save','eja-partner-asaas-get','eja-partner-asaas-simulate'].includes(action))fail(403,'Visualização somente para consulta.');const id=validId(b.previewPartnerId);const profile=(await db.collection(collection).doc(id).get()).data();if(!profile)fail(404,'Parceiro não encontrado.');if(['eja-partner-demo-expand','eja-partner-demo-add','eja-partner-demo-enroll','eja-partner-profile-save','eja-partner-brand-save','eja-partner-pricing-save','eja-partner-asaas-simulate'].includes(action)&&profile.isDemo!==true)fail(403,'Simulação exclusiva do cadastro de teste.');u={...u,uid:id,role:'parceiro',profile};}
 if(action==='eja-partner-maintenance-status'&&b.workspace===true){
  const {maintenance}=await maintenanceAction(db,b,u);
  if(maintenance)return {maintenance};
  const profile=u.profile??(await db.collection(collection).doc(u.uid).get()).data();
  const license=partnerLicenseStatus(profile);
  const dashboard=b.dashboard===true&&!license.blocked&&!license.simulate?await partnerDashboard(db,u,profile):null;
  return {maintenance:null,license,dashboard};
 }
 if(action.startsWith('eja-partner-maintenance-'))return maintenanceAction(db,b,u);
 if(u.role==='parceiro')await assertPartnerAvailable(db,u.uid);
 let account;
 if(u.role==='parceiro'){
  account=u.profile??(await db.collection(collection).doc(u.uid).get()).data();
  if(action==='eja-partner-license-status')return partnerLicenseStatus(account);
  if(account?.isDemo&&account.trialGatePreview===true&&action!=='eja-partner-trial-plans')fail(403,'Simulação do fim da demonstração ativa.');
  if(!account?.isDemo&&expiredTrial(account)&&!['eja-partner-dashboard','eja-partner-trial-plans','eja-partner-trial-plan-request','eja-partner-monthly-first'].includes(action))
   fail(403,'Escolha um plano e confirme o pagamento para continuar.');
 }
 if(action==='eja-partner-brand-save'){
  if(u.role!=='parceiro'||u.operatorUid)fail(403,'Configuração exclusiva do titular da instituição.');
  const ref=db.collection(collection).doc(u.uid);
  if(!['trial','active'].includes(partnerAccess((await ref.get()).data())))fail(403,'Licença indisponível.');
  const logo=validateInstitutionLogo(b.logo);
  await ref.update({institutionLogo:logo,institutionLogoUpdatedAt:new Date().toISOString()});
  return {logo};
 }
 if(['eja-partner-trial-plans','eja-partner-trial-plan-request'].includes(action)){
  if(u.role!=='parceiro'||u.operatorUid)fail(403,'Escolha exclusiva do titular.');
  const ref=db.collection(collection).doc(u.uid),plans=db.collection('se7EjaPartnerPlans');
  const eligible=p=>p?.active===true&&p.state==='trial'&&!p.isDemo&&partnerAccess(p)==='expired';
  if(action==='eja-partner-trial-plans'){
   const p=(await ref.get()).data();
   if(!eligible(p)&&p?.isDemo!==true)fail(403,'A escolha do plano fica disponível ao fim da demonstração.');
   const rows=await plans.where('active','==',true).limit(100).get();
   return {rows:rows.docs.map(doc=>{const {name,monthlyCents,days,studentLimit,operatorLimit,mode}=doc.data();return {id:doc.id,name,monthlyCents,days,studentLimit,operatorLimit:operatorLimit??null,mode};})};
  }
  const planRef=plans.doc(validId(b.planId));
  return db.runTransaction(async tx=>{
   const [account,plan]=await Promise.all([tx.get(ref),tx.get(planRef)]);
   if(!eligible(account.data()))fail(403,'A escolha do plano fica disponível ao fim da demonstração.');
   const selected=plan.data();
   if(selected?.active!==true)fail(404,'Plano indisponível.');
   if(account.data().trialInvoiceId&&account.data().requestedPlanId!==plan.id)fail(409,'O boleto do plano já foi solicitado. Entre em contato com a SE7 para alterar a escolha.');
   tx.update(ref,{requestedPlanId:plan.id,requestedPlanName:selected.name,requestedPlanAt:new Date().toISOString()});
   return {ok:true};
  });
 }
 if(action.startsWith('eja-partner-monthly-'))return monthlyAction(db,b,u);
 if(action.startsWith('eja-partner-operators-'))return operatorAction(db,auth,b,u,partnerAccess);
 if(action.startsWith('eja-partner-charges-'))return partnerChargeAction(db,b,u);
 if(action.startsWith('eja-partner-asaas-'))return integrationAction(db,b,u,partnerAccess);
 if(['eja-partner-pricing-get','eja-partner-pricing-save'].includes(action)){
  if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
  const ref=db.collection(collection).doc(u.uid),p=(await ref.get()).data();if(!p)fail(404,'Parceiro não encontrado.');
  const mode=p.mode||'both', allowed={single:mode!=='modular',modular:mode!=='prova-unica'};
  if(action==='eja-partner-pricing-get')return {pricing:p.studentPricing||{},allowed,receivingConfigured:false};
  if(!['active','trial'].includes(partnerAccess(p)))fail(403,'Licença indisponível.');
  const v=b.pricing||{},out={};const amount=x=>{if(!Number.isSafeInteger(x)||x<1||x>10000000)fail(400,'Informe valores positivos de até R$ 100.000,00.');return x;};
  if(allowed.single){if(typeof v.single?.enabled!=='boolean')fail(400,'Configure a Prova Única.');out.single={enabled:v.single.enabled};if(v.single.enabled){out.single.cashCents=amount(v.single.cashCents);if(v.single.cardCents!=null)out.single.cardCents=amount(v.single.cardCents);out.single.installmentsEnabled=v.single.installmentsEnabled===true;if(out.single.installmentsEnabled){const count=v.single.installments;if(!Number.isInteger(count)||count<2||count>12)fail(400,'Escolha de 2 a 12 parcelas.');out.single.installments=count;out.single.installmentCents=amount(v.single.installmentCents);}}}
  if(allowed.modular){out.modular={};for(const n of [3,6,9]){const x=v.modular?.[n];if(typeof x?.enabled!=='boolean')fail(400,'Configure a duração '+n+' meses.');out.modular[n]={enabled:x.enabled};if(x.enabled){out.modular[n].monthlyCents=amount(x.monthlyCents);if(x.cardCents!=null)out.modular[n].cardCents=amount(x.cardCents);out.modular[n].cashEnabled=x.cashEnabled===true;if(x.cashEnabled)out.modular[n].cashCents=amount(x.cashCents);}}}
  await ref.update({studentPricing:out,studentPricingUpdatedAt:new Date().toISOString()});return {ok:true};
 }
 if(['eja-partner-profile-get','eja-partner-profile-save'].includes(action)){
  if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
  const ref=db.collection(collection).doc(u.uid),p=(await ref.get()).data();if(!p)fail(404,'Parceiro não encontrado.');
  const fields=institutionFields;
  if(action==='eja-partner-profile-get')return {profile:{...Object.fromEntries(Object.keys(fields).map(k=>[k,p.businessProfile?.[k]||''])),loginEmail:p.email||'',companyName:p.businessProfile?.companyName||p.name||''}};
  if(!['active','trial'].includes(partnerAccess(p)))fail(403,'Licença indisponível.');
  const data=Object.fromEntries(Object.entries(fields).map(([k,n])=>[k,clean(b.profile?.[k],n)]));
  if(data.companyName.length<3)fail(400,'Informe o nome da empresa.');
  if(data.contactEmail&&!/^\S+@\S+\.\S+$/.test(data.contactEmail))fail(400,'E-mail de contato inválido.');
  if(data.taxId){const d=data.taxId.replace(/\D/g,'');if(d.length!==14||/^(\d)\1+$/.test(d))fail(400,'Informe um CNPJ válido.');const check=weights=>{const v=weights.reduce((a,w,i)=>a+Number(d[i])*w,0)%11;return v<2?0:11-v;};if(check([5,4,3,2,9,8,7,6,5,4,3,2])!==Number(d[12])||check([6,5,4,3,2,9,8,7,6,5,4,3,2])!==Number(d[13]))fail(400,'CNPJ inválido.');data.taxId=d;}
  data.state=data.state.toUpperCase();if(data.state&&!/^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(data.state))fail(400,'UF inválida.');
  await ref.update({businessProfile:data,profileUpdatedAt:new Date().toISOString()});return {ok:true};
 }
 if(action.startsWith('eja-partner-slots-'))return slotAction(db,b,u,partnerAccess);
 if(action==='eja-partner-dashboard'){
  if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
  return partnerDashboard(db,u,account);
 }
 if(action==='eja-partner-student'){
  if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
  const p=(await db.collection(collection).doc(u.uid).get()).data();
  if(!['trial','active'].includes(partnerAccess(p)))fail(403,'Acesso comercial inativo.');
  const id=validId(b.id);if(p.isDemo===true||trialActive(p)){const d=(await db.collection(collection).doc(u.uid).collection('demoStudents').doc(id).get()).data();if(!d)fail(404,'Aluno demonstrativo não encontrado.');return {name:d.name,mode:d.mode,status:d.status,paymentState:'Simulação — sem cobrança',examState:d.status==='Concluído'?'Concluída':'Não iniciada',grade:d.status==='Concluído'?8:null,subjects:[]};}const s=(await db.collection('students').doc(id).get()).data();
  if(!s||s.partnerId!==u.uid)fail(404,'Matrícula não encontrada.');
  const [course,contract,attempt]=await Promise.all([db.collection('courses').doc(validId(s.courseId)).get(),db.collection('se7EjaContracts').doc(id).get(),db.collection('se7EjaAttempts').doc(id).get()]);
  const c=contract.data(),a=attempt.data(),mode=course.data()?.ejaMode||'';
  const modular=mode==='modular'?await db.collection('se7EjaModularAttempts').where('studentId','==',id).limit(100).get():null;
  return {name:s.fullname||'',mode,status:s.status||'',paymentState:c?.paymentState||s.ejaModularFinanceState||'',examDate:c?.exam?.date||'',examState:a?.state||'',grade:s.ejaResult?.grade??null,approved:s.ejaResult?.approved??null,subjects:modular?modular.docs.filter(d=>d.data().courseId===s.courseId).map(d=>({subjectId:d.data().subjectId,status:d.data().status,grade:['completed','expired'].includes(d.data().status)?d.data().grade??null:null})):[]};
 }
 if(action==='eja-partner-demo-expand'){
  if(u.role!=='parceiro')fail(403,'Acesso restrito.');
  const ref=db.collection(collection).doc(u.uid),quantity=Number(b.quantity);if(!Number.isSafeInteger(quantity)||quantity<1||quantity>1000)fail(400,'Quantidade inválida.');
  const event=ref.collection('demoEvents').doc(validId(b.requestId));
  await db.runTransaction(async tx=>{const [p,e]=await Promise.all([tx.get(ref),tx.get(event)]);if(p.data()?.isDemo!==true||partnerAccess(p.data())!=='active')fail(403,'Simulação indisponível.');if(e.exists)return;tx.update(ref,{studentLimit:p.data().studentLimit+quantity});tx.create(event,{quantity,at:new Date().toISOString()});});return {ok:true};
 }
 if(action==='eja-partner-demo-enroll'){
  if(u.role!=='parceiro')fail(403,'Acesso restrito.');
  const ref=db.collection(collection).doc(u.uid),requestId=validId(b.requestId),courseId=validId(b.courseId);
  const course=(await db.collection('courses').doc(courseId).get()).data();
  if(!course||course.nivel!=='Supletivo'||!['prova-unica','modular'].includes(course.ejaMode))fail(400,'Selecione uma modalidade EJA.');
  const entry=ref.collection('demoStudents').doc('form-'+requestId);
  return db.runTransaction(async tx=>{const [account,old]=await Promise.all([tx.get(ref),tx.get(entry)]);const p=account.data();const trial=trialActive(p);if(!trial&&(p?.isDemo!==true||partnerAccess(p)!=='active'))fail(403,'Ficha exclusiva do parceiro demonstrativo.');if(old.exists)return {student:{id:entry.id,code:old.data().code},simulated:true};const code='TESTE-'+requestId.slice(0,8).toUpperCase();const used=trial?p.demoCount||0:p.usedSlots||0;if(trial&&used>=(await trialPlan(db,tx)).studentLimit)fail(409,'Limite da demonstração atingido.');tx.create(entry,{name:'Aluno demonstrativo '+(used+1),mode:course.ejaMode,status:'Ativo',code,enrollmentDate:new Date().toISOString().slice(0,10),registeredAt:new Date().toISOString()});tx.update(ref,trial?{demoCount:used+1}:{usedSlots:used+1,studentLimit:Math.max(p.studentLimit||0,used+1)});return {student:{id:entry.id,code},simulated:true};});
 }
 if(action==='eja-partner-demo-add'){
  if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
  const ref=db.collection(collection).doc(u.uid);
  const mode=b.mode;
  if(!['prova-unica','modular'].includes(mode))fail(400,'Modalidade inválida.');
  await db.runTransaction(async tx=>{
   const p=(await tx.get(ref)).data();
   if(p.isDemo===true&&partnerAccess(p)==='active'){if(p.usedSlots>=p.studentLimit)fail(409,'Limite de vagas atingido.');tx.create(ref.collection('demoStudents').doc(),{name:'Aluno demonstrativo '+(p.usedSlots+1),mode,status:'Ativo',enrollmentDate:new Date().toISOString().slice(0,10)});tx.update(ref,{usedSlots:p.usedSlots+1});return;}if(partnerAccess(p)!=='trial')fail(403,'Simulação exclusiva do período de experiência.');
   const count=p.demoCount||0;if(count>=(await trialPlan(db,tx)).studentLimit)fail(409,'Limite de simulações atingido.');
   tx.create(ref.collection('demoStudents').doc(),{name:'Aluno demonstrativo '+(count+1),mode,status:'Simulação',enrollmentDate:new Date().toISOString().slice(0,10)});
   tx.update(ref,{demoCount:count+1});
  });return {ok:true};
 }
 if(action==='eja-partner-license-history'){
  if(!['master','parceiro'].includes(u.role))fail(403,'Acesso restrito.');
  const id=u.role==='parceiro'?u.uid:validId(b.id);
  const rows=await db.collection(collection).doc(id).collection('licenseEvents').orderBy('at','desc').limit(50).get();
  return {rows:rows.docs.map(d=>{const p=d.data();return {id:d.id,at:p.at,kind:p.kind,plan:p.plan||'',monthlyCents:p.monthlyCents??null,licenseEndsAt:p.licenseEndsAt||null};})};
 }
 if(u.role!=='master')fail(403,'Acesso exclusivo do Master.');
 if(action==='eja-partner-invite'){
  const token=randomBytes(32).toString('base64url'),now=Date.now();
  await db.collection(invitationCollection).doc(invitationHash(token)).create({createdBy:u.uid,createdAt:now,expiresAt:now+trialDuration});
  return {token};
 }
 const plans=db.collection('se7EjaPartnerPlans');
 if(action==='eja-partner-plans'){
  await seedPlans(db,plans);const rows=await plans.limit(100).get();return {rows:rows.docs.map(d=>({id:d.id,...d.data()}))};
 }
 if(action==='eja-partner-plan-save'){
  const name=clean(b.name,80),monthlyCents=Number(b.monthlyCents),days=Number(b.days);
  if(name.length<2||!Number.isSafeInteger(monthlyCents)||monthlyCents<0||monthlyCents>10000000||!Number.isInteger(days)||days<1||days>366)fail(400,'Informe nome, valor em centavos e vigência de 1 a 366 dias.');
  const mode=b.mode,studentLimit=Number(b.studentLimit),extraCents=Number(b.extraCents);
  if(!['prova-unica','modular','both'].includes(mode)||!Number.isSafeInteger(studentLimit)||studentLimit<1||studentLimit>100000||!Number.isSafeInteger(extraCents)||extraCents<1||extraCents>10000000)fail(400,'Informe modalidade, franquia e preço adicional válidos.');
  const operatorMonthlyCents=b.operatorMonthlyCents;
  if(operatorMonthlyCents!==undefined&&(!Number.isSafeInteger(operatorMonthlyCents)||operatorMonthlyCents<0||operatorMonthlyCents>10000000))
   fail(400,'Informe um valor mensal válido por usuário extra.');
  const config=b.addonConfig;
  if(config!==undefined){
   const {operatorLimit,studentAdmissionCents,operatorAdmissionCents}=config||{};
   if(!Number.isSafeInteger(operatorLimit)||operatorLimit<0||operatorLimit>100||
      ![studentAdmissionCents,operatorAdmissionCents].every(v=>Number.isSafeInteger(v)&&v>=0&&v<=10000000))
    fail(400,'Confira a quantidade de usuários e os valores das taxas de adesão.');
  }
  const addonFields=config?{
   operatorLimit:config.operatorLimit,
   studentAdmissionCents:config.studentAdmissionCents,
   operatorAdmissionCents:config.operatorAdmissionCents
  }:{};
  const ref=b.id?plans.doc(validId(b.id)):plans.doc();
  await ref.set({name,monthlyCents,days,mode,studentLimit,extraCents,...addonFields,...(operatorMonthlyCents===undefined?{}:{operatorMonthlyCents}),active:b.active!==false,updatedAt:new Date().toISOString(),updatedBy:u.uid},{merge:true});
  return {id:ref.id};
 }
 if(action==='eja-partner-license-renew'){
  const ref=db.collection(collection).doc(validId(b.id)),planRef=plans.doc(validId(b.planId));
  const event=ref.collection('licenseEvents').doc(validId(b.requestId));
  return db.runTransaction(async tx=>{
   const [account,plan,previous]=await Promise.all([tx.get(ref),tx.get(planRef),tx.get(event)]);
   if(previous.exists)return {ok:true,licenseEndsAt:previous.data().licenseEndsAt};
   if(!account.exists||!plan.exists||plan.data().active!==true)fail(404,'Parceiro ou plano ativo não encontrado.');
   if(!account.data().isDemo&&expiredTrial(account.data()))fail(409,'A ativação depende da confirmação do primeiro boleto.');
   const p=plan.data(),now=Date.now(),old=account.data(),base=old.state==='active'?Math.max(now,Date.parse(old.licenseEndsAt)||0):now;
   const licenseEndsAt=new Date(base+p.days*86400000).toISOString(),at=new Date(now).toISOString();
   if(!Number.isSafeInteger(p.studentLimit)||!['prova-unica','modular','both'].includes(p.mode))fail(409,'Configure a franquia e modalidade do plano antes da ativação.');
   const used=Number.isSafeInteger(old.usedSlots)?old.usedSlots:(await tx.get(db.collection('students').where('partnerId','==',ref.id))).size;
   const fields={active:true,state:'active',planId:plan.id,plan:p.name,monthlyCents:p.monthlyCents,licenseEndsAt,trialEndsAt:null,requestedPlanId:null,requestedPlanName:null,requestedPlanAt:null,mode:p.mode,extraCents:p.extraCents,studentLimit:Math.max(old.studentLimit||0,p.studentLimit),usedSlots:used};
   tx.update(ref,{...fields,updatedAt:at,updatedBy:u.uid});
   tx.create(event,{kind:'manual-renewal',plan:p.name,monthlyCents:p.monthlyCents,licenseEndsAt,at,actor:u.uid});
   return {ok:true,licenseEndsAt};
  });
 }
 if(action==='eja-partner-demo-delete'){const ref=db.collection(collection).doc(demoId);const p=(await ref.get()).data();if(p?.isDemo!==true)fail(404,'Cadastro demonstrativo não encontrado.');await ref.update({active:false,state:'suspended'});await auth.deleteUser(demoId).catch(e=>{if(e.code!=='auth/user-not-found')throw e;});await db.recursiveDelete(ref);return {ok:true};}
 if(action==='eja-partner-list'){
  await seedDemo(db,auth,u.uid);const rows=await db.collection(collection).limit(500).get();
  const sample=new Map(rows.docs.map(doc=>[doc.data().planId,doc.data()]));
  const catalog=new Map(await Promise.all([...sample].map(async([id,p])=>[id,await readPartnerPlan(db,p)])));
  return {rows:rows.docs.map(doc=>{const p=doc.data();return {...view(doc.id,p),...partnerPlanValues(p,catalog.get(p.planId))};})};
 }
 if(action==='eja-partner-create'){
  const name=clean(b.name,120),email=clean(b.email,200).toLowerCase(),days=Number(b.days);
  if(name.length<3||!/^\S+@\S+\.\S+$/.test(email)||!Number.isInteger(days)||days<1||days>90)fail(400,'Informe nome, e-mail e prazo entre 1 e 90 dias.');
  password(b.password);const uid='parceiro_'+randomUUID();
  await auth.createUser({uid,email,password:b.password,displayName:name});
  try{await db.collection(collection).doc(uid).create({name,email,active:true,state:'trial',trialEndsAt:new Date(Date.now()+days*86400000).toISOString(),trialStudentBlockAt:Date.now()+days*86400000+trialGraceMs,createdAt:new Date().toISOString(),createdBy:u.uid});}
  catch(e){await auth.deleteUser(uid).catch(()=>{});throw e;}
  return {id:uid};
 }
 if(action==='eja-partner-state'){
  const ref=db.collection(collection).doc(validId(b.id));
  if(!['trial','active','suspended'].includes(b.state))fail(400,'Situação inválida.');
  const days=Number(b.days);
  if(b.state==='trial'&&(!Number.isInteger(days)||days<1||days>90))fail(400,'Prazo inválido.');
  await db.runTransaction(async tx=>{
   const account=await tx.get(ref);
   if(!account.exists)fail(404,'Parceiro não encontrado.');
   if(b.state==='active')fail(409,'Ative ou renove a licença pelo plano comercial.');
   tx.update(ref,{active:b.state!=='suspended',state:b.state,...(b.state==='trial'?{trialEndsAt:new Date(Date.now()+days*86400000).toISOString(),trialStudentBlockAt:Date.now()+days*86400000+trialGraceMs,trialInvoiceId:null}:{}),updatedBy:u.uid,updatedAt:new Date().toISOString()});
  });return {ok:true};
 }
 fail(400,'Operação de parceiro inválida.');
}
export async function partnerReferral(db,tx,data,course,partnerPlan){
 if(!data.partnerId)return null;
 if(!['prova-unica','modular'].includes(course.ejaMode)||course.nivel!=='Supletivo')fail(400,'Modalidade não disponível pelo parceiro.');
 const id=validId(data.partnerId);
 if(!id.startsWith('parceiro_'))fail(400,'Link inválido.');
 await assertPartnerAvailable(db,id,tx);
 const p=(await tx.get(db.collection(collection).doc(id))).data();
 if(p?.isDemo===true||partnerAccess(p)!=='active')fail(403,'Parceiro indisponível para matrículas reais.');
 if(!Number.isSafeInteger(p.studentLimit)||!Number.isSafeInteger(p.usedSlots))fail(409,'Configure a franquia do parceiro antes de matricular.');
 if(p.mode!=='both'&&p.mode!==course.ejaMode)fail(403,'Modalidade não incluída no plano contratado.');
 if(p.usedSlots>=p.studentLimit)fail(409,'Limite de vagas do parceiro atingido. Adquira novas vagas.');
 if(!partnerPlan)fail(409,'Plano financeiro ausente.');const account=(await tx.get(db.collection('se7PartnerAsaasPrivate').doc(id))).data();if(account?.state!=='webhook_configured'||account.approval!=='APPROVED'||!account.webhookId||process.env.SE7_PARTNER_BILLING_ENABLED!=='true')fail(409,'Recebimentos indisponíveis.');const current=partnerPaymentSchedule(p.studentPricing,course.ejaMode,data.ejaDurationMonths,partnerPlan.choice,partnerPlan.firstDate);if(current.map(x=>x.amountCents).join(',')!==partnerPlan.quote)fail(409,'Preços alterados. Atualize a ficha.');tx.update(db.collection(collection).doc(id),{usedSlots:p.usedSlots+1});
 return {partnerId:id,enrollmentSource:'partner'};
}
