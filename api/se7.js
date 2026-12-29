import {studentAddressFields,resolveStudentAddress} from '../assets/se7-student-address.js';
import {employeePoint,employeePunch} from '../server/employee-point.mjs';
import {assertTrialStudentAccess} from '../server/eja-partner-plan-values.mjs';
import {partnerSandboxConfig} from '../server/partner-sandbox.mjs';
import {partnerStudentCharge,partnerStudentInvoices,partnerEnrollmentOffer,preparePartnerEnrollment,reservePartnerCharges,partnerPaymentSchedule} from '../server/eja-partner-asaas.mjs';
import {matrizPushAction,publishMatrizPush,publishMatrizPayment,publishConsultantEnrollment,publishConsultantPayout,publishEmployeePunch} from '../server/matriz-push.mjs';
import {academicRegister} from '../server/academic-registers.mjs';
import {consultantArtworkAction} from '../server/eja-consultant-artwork.mjs';
import {needsEnrollmentPolo,enrollmentPoloIds,publicEnrollmentPolo} from '../server/public-enrollment-polo.mjs';
import {consultantAction,consultantPreview,consultantCatalog,requestConsultantAccess,isConsultantEmployee,approvedLinkedConsultant,enrollmentReferral,writeReferral} from '../server/eja-consultants.mjs';
import {partnerIdentity,partnerAction,partnerReferral,registerPartnerInvitation} from '../server/eja-partners.mjs';
import {saveEjaEnrollment,singleExamOnlineClass,reconcileSingleExamClass} from '../server/eja-enrollment.mjs';
import {getStorage} from 'firebase-admin/storage';
import {createHash} from 'node:crypto';
import {stepInternshipBilling,startInternshipBilling} from '../server/internship-billing.mjs';
import {verifyPreceptorContract} from '../server/preceptor-contracts.mjs';
import {studentTerms,verifyStudentTerm} from '../server/internship-student-terms.mjs';
import {studentTermFiles} from '../server/internship-student-term-files.mjs';
import {agreementFiles} from '../server/internship-agreement-files.mjs';
import {agreementTerm,verifyAgreementTerm} from '../server/internship-agreement-terms.mjs';
import {internshipAgreements} from '../server/internship-agreements.mjs';
import {schoolCensus} from '../server/school-census.mjs';
import {clearAudit} from '../server/audit-maintenance.mjs';
import {mutationAction,browserMutation} from '../assets/se7-audit-policy.js';
import {preceptorContracts,hasAuthorizedPreceptor} from '../server/preceptor-contracts.mjs';
import {internships} from '../server/internships.mjs';
import {preceptorPayment} from '../server/internship-payroll.mjs';
import {internshipDocuments} from '../server/internship-documents.mjs';
import {authorizeEnrollmentEmail} from '../server/email-dedup.mjs';
import {employmentPatch} from '../server/collaborator-lifecycle.mjs';
import {collaboratorDelete} from '../server/collaborator-delete.mjs';
import {installmentQuote,installmentPay,installmentStatus} from '../server/card-installments.mjs';
import {dispatch as renegotiations,consultationFailure} from '../server/renegotiations.mjs';
import {rejectAgreement} from '../server/agreements.mjs';
import {collaboratorDuplicates} from '../server/collaborator-duplicates.mjs';
import {collaboratorAccess} from '../server/collaborator-access.mjs';
import {saveCollaborator} from '../server/collaborators.mjs';
import {expenses} from '../server/expenses.mjs';
import {submitDocument,reviewDocument} from '../server/document-drive-review.mjs';
import {materials} from '../server/materials.mjs';
import {justification as attendanceJustification} from '../server/attendance-justification.mjs';
import {attendancePolo} from '../server/attendance-polo.mjs';
import {save as saveLessonRealization} from '../server/lesson-realization.mjs';
import {assertStudentMaintenance, publicMaintenance, readMaintenance, saveMaintenance} from '../server/student-maintenance.mjs';
import * as portalAdmin from '../server/portal-admin.mjs';
import {cardPrepare,cardPay} from '../server/card-payment.mjs';
import {annualAction,verifyAnnual} from '../server/annual-statements.mjs';
import {issuePayrollReport,verifyPayrollReport} from '../server/payroll-report.mjs';
import {dispatchPayment} from '../server/payroll-payments.mjs';
import {dispatchReceipt} from '../server/payroll-receipt.mjs';
import {saveStudentAvatar} from '../server/student-avatar.mjs';
import {studentTechnicalRelease} from '../server/student-technical-release.mjs';
import {readProfile,saveProfile,staffProfile} from '../server/user-profile.mjs';
import * as eja from '../server/eja-workflow.mjs';
import {isEja,isSingleExam} from '../server/eja-policy.mjs';
import * as polos from '../server/polos.mjs';
import {scannerCors,nativeRequestAllowed} from '../server/scanner-access.mjs';
import * as documentAuthorizations from '../server/academic-document-authorizations.mjs';
import * as academicDocuments from '../server/academic-documents.mjs';
import * as diplomaIssuance from '../server/diploma-issuance.mjs';
import {saveCourse as saveCourseConfiguration} from '../server/course-configuration.mjs';
import {modularExamAction} from '../server/eja-modular-exam-admin.mjs';
import {modularAcademicMonitorAction} from '../server/eja-modular-monitor.mjs';
import {modularStudentExamAction} from '../server/eja-modular-attempt.mjs';
import {modularMaterialsAction} from '../server/eja-modular-materials.mjs';
import {modularReadinessAction,modularEnrollmentGate} from '../server/eja-modular-readiness.mjs';
import {modularStudentSnapshotAction,modularStudentMaterialsAction,modularStudentActivityAction} from '../server/eja-modular-student.mjs';
import {modularTuitionAction} from '../server/eja-modular-tuition.mjs';
import {modularBindFirstPayment} from '../server/eja-modular-finance-link.mjs';
import {modularFinancePlanAction} from '../server/eja-modular-finance-plan.mjs';
import {saveClass,setClassAdmissions} from '../server/class-registration.mjs';
import {readClassWhatsAppForMaster, readClassWhatsAppForStudent} from '../server/class-whatsapp.mjs';
import * as academicIngress from '../server/academic-ingress.mjs';
import {today as enrollmentToday,planEntry,canAttend} from '../assets/se7-ingress-policy.js';
import * as enrollmentAsaas from '../server/enrollment-asaas.mjs';
import {preview as portalPreview} from '../server/portal-preview.mjs';
import * as exams from '../server/exams.mjs';
import {reviewLocal} from '../server/enrollment-finance.mjs';
import * as notices from '../server/notices.mjs';
import * as financeBatch from '../server/finance-batch.mjs';
import * as mail from '../server/email.mjs';
import {waConfig,setConsent,enrollmentNotifications,examNotification,listMessages,sendJob,checkConnection,centralTest} from '../server/whatsapp.mjs';
import {services,FieldValue as F} from '../server/admin.mjs';
import {randomBytes} from 'node:crypto';
import * as asaas from '../server/asaas.mjs';
import * as replacement from '../server/asaas-replacement.mjs';
import * as asaasBulk from '../server/asaas-bulk.mjs';
import {roles,tabs,docTypes,digest,cpfKey,studentUid,alias,validId,password,hashPassword,verifyPassword,publicStudent,validCPF} from '../server/security.mjs';
const PROJECT='sistema-escolar-nuvem';
const APIKEY='AIzaSyBeJ-fqzwiQt0PZEKQ6e8zAPSuh7WRuaHo';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const at=()=>F.serverTimestamp();
async function authPassword(email,senha){const r=await fetch(`${process.env.NODE_ENV==='test'&&process.env.FIREBASE_AUTH_EMULATOR_HOST?'http://'+process.env.FIREBASE_AUTH_EMULATOR_HOST+'/identitytoolkit.googleapis.com/v1':'https://identitytoolkit.googleapis.com/v1'}/accounts:signInWithPassword?key=${partnerSandboxConfig()?.apiKey||APIKEY}`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({email,password:senha,returnSecureToken:true}),signal:AbortSignal.timeout(10000)});const d=await r.json();return r.ok?d:null;}
async function limits(db,req,action,account=''){
 const ip=req.headers['x-vercel-forwarded-for']||req.headers['x-forwarded-for']||req.socket?.remoteAddress||'unknown';const bucket=Math.floor(Date.now()/900000);
 for(const [key,max] of [[`ip:${ip}`,action.startsWith('audit:')?300:action.startsWith('gateway:')?600:action.startsWith('email-send:')?2000:action.startsWith('asaas-bulk:')?180:action==='signup'?8:40],...(account?[[`account:${account}`,12]]:[])]){
  const ref=db.collection('se7RateLimits').doc(digest(`${action}:${key}:${bucket}`));
  await db.runTransaction(async tx=>{const snap=await tx.get(ref);const count=snap.exists?snap.data().count:0;if(count>=max)fail(429,'Muitas tentativas. Aguarde 15 minutos.');tx.set(ref,{count:count+1,expiresAt:new Date((bucket+2)*900000)});});
 }
}
async function identity(auth,db,req){
 const token=(req.headers.authorization||'').match(/^Bearer (.+)$/)?.[1];if(!token)fail(401,'Entre novamente.');
 let user;try{user=await auth.verifyIdToken(token,true);}catch{fail(401,'Sessão inválida. Entre novamente.');}
 if(user.uid===process.env.SE7_MASTER_UID)return {...user,role:'master'};
 const staff=await db.collection('se7Staff').doc(user.uid).get();if(staff.exists&&!staff.data().disabled){const profile=staff.data();if(profile.perfil!=='totem'){const linked=profile.teacherId?await db.collection('teachers').doc(validId(profile.teacherId)).get():null;if(!linked?.exists||linked.data().active===false||profile.accessAuthorized===false)fail(403,'Acesso não autorizado no cadastro do colaborador. Contate o Master.');if(profile.perfil==='master'&&profile.masterAccess!==true)fail(403,'Acesso Master não autorizado.');}return polos.activeAccess(db,{...user,role:profile.perfil,profile});}
 const preceptorAccount=await db.collection('se7PreceptorAccounts').doc(user.uid).get();if(preceptorAccount.exists){const a=preceptorAccount.data(),p=await db.collection('se7Preceptors').doc(validId(a.preceptorId)).get();if(a.mustChangePassword&&(!a.temporaryExpiresAt||Date.parse(a.temporaryExpiresAt)<Date.now()))fail(403,'Senha temporária expirada. Solicite uma nova à instituição.');if(!p.exists||!p.data().active||p.data().authUid!==user.uid||!await hasAuthorizedPreceptor(db,p.id))fail(403,'Acesso de preceptor inativo.');return {...user,role:'preceptor',preceptorId:a.preceptorId,mustChangePassword:!!a.mustChangePassword,profile:{nome:p.data().name,email:p.data().email}};}
 if(user.uid.startsWith('parceiro_'))return partnerIdentity(db,user);
 if(user.uid.startsWith('consultor_')){
  const consultant=await db.collection('se7EjaConsultants').doc(user.uid).get();
  if(consultant.data()?.accessState==='pending')fail(403,'Seu primeiro acesso está aguardando aprovação do Master.');
  if(!consultant.data()?.active)fail(403,'Acesso de consultor inativo.');
  const parentUid=consultant.data().linkedStaffUid;
  if(parentUid){
   const parent=await auth.getUser(parentUid).catch(error=>{if(error.code==='auth/user-not-found')return null;throw error;});
   if(!parent||parent.disabled)fail(403,'A conta vinculada está indisponível. Consulte o Master.');
  }
  return {...user,role:'consultor',profile:consultant.data()};
 }
 const sid=user.studentId;if(!sid)fail(403,'Conta sem permissão. Contate o master.');
 const doc=await db.collection('students').doc(validId(sid)).get();const s=doc.exists?doc.data():null;
 if(!s||s.se7AuthUid!==user.uid||s.portalBlocked||s.se7AuthLock||(s.portalSessionVersion||0)!==(user.portalVersion||0))fail(403,'Acesso alterado. Entre novamente ou contate a instituição.');
 await assertStudentMaintenance(db,sid,s);
 await assertTrialStudentAccess(db,s);
 if(s.portalMustChangePassword&&(!s.portalTemporaryExpiresAt||Date.parse(s.portalTemporaryExpiresAt)<Date.now()))fail(403,'Senha temporária expirada.');
 return polos.activeAccess(db,{...user,role:'aluno',studentId:sid,student:s});
}
const master=u=>{if(u.role!=='master')fail(403,'Acesso restrito ao master.');};
async function audit(db,id,u,action){await db.collection('students').doc(id).collection('portalAdminEvents').add({action,actorName:u.name||u.email||'Master',actorEmail:u.email||'',at:at()});}
async function claims(auth,uid,values){const user=await auth.getUser(uid);await auth.setCustomUserClaims(uid,{...user.customClaims,...values});}
async function prepareStudent(db,doc){
 const s=doc.data();const cpf=String(s.cpf||'').replace(/\D/g,'');if(cpf.length!==11)fail(400,`Aluno ${doc.id}: CPF ausente ou inválido.`);
 const idx=db.collection('se7CpfIndex').doc(cpfKey(cpf));const priv=db.collection('se7Credentials').doc(doc.id);
 const cred=s.portalCredential|| (s.senhaAluno||s.code?await hashPassword(String(s.senhaAluno||s.code).trim()):null);
 await db.runTransaction(async tx=>{const [existing,old]=await Promise.all([tx.get(idx),tx.get(priv)]);if(existing.exists&&existing.data().studentId!==doc.id)fail(409,'Há CPFs duplicados. Corrija os cadastros antes de migrar.');
 tx.set(idx,{studentId:doc.id});if(cred&&!old.exists)tx.set(priv,{credential:cred});tx.update(doc.ref,{senhaAluno:F.delete(),portalCredential:F.delete(),se7AuthUid:studentUid(doc.id)});});
 return {...publicStudent(s),se7AuthUid:studentUid(doc.id)};
}
async function findStudent(db,cpf){const idx=await db.collection('se7CpfIndex').doc(cpfKey(cpf)).get();if(!idx.exists)fail(401,'CPF ou senha inválidos. Solicite ajuda à instituição.');const doc=await db.collection('students').doc(idx.data().studentId).get();if(!doc.exists||String(doc.data().cpf||'').replace(/\D/g,'')!==cpf)fail(401,'CPF ou senha inválidos.');return doc;}
async function loginStudent(auth,db,req,b){
 const cpf=String(b.cpf||'').replace(/\D/g,'');if(cpf.length!==11||typeof b.password!=='string'||b.password.length>128)fail(401,'CPF ou senha inválidos.');await limits(db,req,'login',cpfKey(cpf));
 const doc=await findStudent(db,cpf);const s=doc.data();if(s.portalBlocked||s.se7AuthLock)fail(401,'CPF ou senha inválidos. Contate a instituição.');
 if(s.portalMustChangePassword&&(!s.portalTemporaryExpiresAt||Date.parse(s.portalTemporaryExpiresAt)<Date.now()))fail(401,'CPF ou senha inválidos ou acesso temporário expirado.');
 const uid=studentUid(doc.id);let user;try{user=await auth.getUser(uid);}catch(e){if(e.code!=='auth/user-not-found')throw e;}
 if(!user){const p=await db.collection('se7Credentials').doc(doc.id).get();if(!p.exists||!await verifyPassword(b.password,p.data().credential))fail(401,'CPF ou senha inválidos.');
  // Legacy codes shorter than Firebase's password minimum still receive a custom login once, then must change.
  const oldPass=b.password.length>=6?b.password:randomBytes(24).toString('hex');
  try{user=await auth.createUser({uid,email:alias(doc.id),password:oldPass,displayName:s.fullname||'Aluno'});}catch(e){if(e.code==='auth/uid-already-exists')fail(409,'Acesso em preparação. Tente novamente.');throw e;}
  await claims(auth,uid,{role:'aluno',studentId:doc.id,portalVersion:s.portalSessionVersion||0});
  await doc.ref.update({se7AuthUid:uid,senhaAluno:F.delete(),portalCredential:F.delete(),...(b.password.length<6?{portalMustChangePassword:true,portalTemporaryExpiresAt:new Date(Date.now()+86400000).toISOString()}: {})});
  await db.collection('se7Credentials').doc(doc.id).delete();
 }else {if(user.disabled||!await authPassword(alias(doc.id),b.password))fail(401,'CPF ou senha inválidos.');await claims(auth,uid,{role:'aluno',studentId:doc.id,portalVersion:s.portalSessionVersion||0});}
 const fresh=await doc.ref.get();await assertStudentMaintenance(db,doc.id,fresh.data());await assertTrialStudentAccess(db,fresh.data());await polos.activeAccess(db,{role:'aluno',student:fresh.data()});if(fresh.data().portalBlocked||fresh.data().se7AuthLock)fail(403,'Acesso alterado. Tente novamente.');return {customToken:await auth.createCustomToken(uid,{role:'aluno',studentId:doc.id,portalVersion:fresh.data().portalSessionVersion||0})};
}
async function lockStudent(db,id){const ref=db.collection('students').doc(id);const lock=randomBytes(12).toString('hex');await db.runTransaction(async tx=>{const d=await tx.get(ref);if(!d.exists)fail(404,'Aluno não encontrado.');if(d.data().se7AuthLock)fail(409,'Outra operação de acesso está em andamento.');tx.update(ref,{se7AuthLock:lock});});return {ref,lock};}
async function unlock(ref,lock){await ref.firestore.runTransaction(async tx=>{const d=await tx.get(ref);if(d.exists&&d.data().se7AuthLock===lock)tx.update(ref,{se7AuthLock:F.delete()});});}
async function publicInfo(db){const snap=await db.collection('config').doc('institution').get();const d=snap.data()||{};const fields=['name','razao','cnpj','email','tel','end','loginDesc','logo','logomarca','urlLogo','logoUrl','image','fileUrl'];return {institution:Object.fromEntries(fields.filter(k=>typeof d[k]==='string').map(k=>[k,d[k]]))};}
async function dispatchOperation({auth,db},req,b,delegated=null){
 const action=b.action;
 if(action==='internship-preceptor-contract-verify'){academicDocuments.publicLimit(req);return verifyPreceptorContract(db,b);}
 if(action==='internship-student-term-verify'){academicDocuments.publicLimit(req);return verifyStudentTerm(db,b);}
 if(action==='internship-agreement-term-verify'){academicDocuments.publicLimit(req);return verifyAgreementTerm(db,b);}
 if(action==='annual-verify'){academicDocuments.publicLimit(req);return verifyAnnual(db,b.token);}
 if(action==='payroll-report-verify'){academicDocuments.publicLimit(req);return verifyPayrollReport(db,b);}
 if(action==='financial-agreement-verify'){academicDocuments.publicLimit(req);const {verify}=await import('../server/financial-document-validation.mjs');return verify(db,b);}
 if(action==='academic-document-verify'){academicDocuments.publicLimit(req);return academicDocuments.verify(db,b);}
 if(action==='public-info')return publicInfo(db);
 if(action==='student-maintenance-status')return publicMaintenance(db);
 if(action==='partner-enrollment-offer'){await limits(db,req,action);return partnerEnrollmentOffer(db,validId(b.partnerId),{demo:b.demonstration===true});}
 if(action==='catalog'){
  const [courses,polosSnapshot,classes]=await Promise.all([
   db.collection('courses').get(),db.collection('polos').where('active','==',true).get(),db.collection('classes').get()
  ]);
  const available=polosSnapshot.docs.map(doc=>({id:doc.id,name:doc.data().name,city:doc.data().city,state:doc.data().state}));
  const groups=classes.docs.map(doc=>doc.data()),poloIds=available.map(polo=>polo.id);
  return {ejaConditions:await eja.publicConditions(db),polos:available,courses:courses.docs.map(doc=>{
   const course=doc.data(),requiresPolo=needsEnrollmentPolo(course);
   return {id:doc.id,name:course.name||'Curso',isEja:isSingleExam(course),hasConsultantReferral:course.ejaMode==='prova-unica',
    ejaMode:course.ejaMode||null,modularDelivery:course.modularDelivery==='presencial'?'presencial':'online',
    requiresPolo,poloIds:requiresPolo?enrollmentPoloIds(doc.id,groups,poloIds):[]};
  })};
 }
 if(action==='partner-invitation-register'){await limits(db,req,'signup');return registerPartnerInvitation(db,auth,b);}
 if(action==='student-login')return loginStudent(auth,db,req,b);
 if(action==='eja-consultant-access-request'){
  await limits(db,req,'signup');
  return requestConsultantAccess(db,auth,b,async(email,password)=>{
   await limits(db,req,'consultant-link',email);
   const login=await authPassword(email,password);
   if(!login?.idToken)return null;
   try{
    const employee=await identity(auth,db,{headers:{authorization:'Bearer '+login.idToken}});
    return isConsultantEmployee(employee)?employee:null;
   }catch(error){
    if(error.status===401||error.status===403)return null;
    throw error;
   }
  });
 }
 if(action==='eja-consultant-catalog'){await limits(db,req,action);return {rows:await consultantCatalog(db)};}
 if(action==='signup'||action==='eja-consultant-enroll'||action==='eja-partner-enroll'){
  const partnerAssisted=action==='eja-partner-enroll';const assisted=action!=='signup';
  const actor=assisted?await identity(auth,db,req):null;
  if(partnerAssisted&&actor.role!=='parceiro')fail(403,'Matrícula direta exclusiva do parceiro.');
  if(assisted&&!partnerAssisted&&!['consultor','master'].includes(actor.role))fail(403,'Matrícula assistida restrita ao consultor e ao Master.');
  const consultantId=!partnerAssisted?(actor?.role==='master'?validId(b.consultantId):actor?.uid):null;
  if(assisted)req.se7AuditIdentity=actor;
  await limits(db,req,'signup',actor?.uid);
  const initialPassword=assisted?randomBytes(9).toString('hex'):b.password;
  password(initialPassword);
  const data=partnerAssisted?{...b.student,partnerId:actor.uid,enrollmentSource:'partner',consultantId:null,whatsappOptIn:false}:assisted?{...b.student,partnerId:null,enrollmentSource:'consultant',consultantId,whatsappOptIn:false}:b.student||{};if(!validCPF(data.cpf))fail(400,'CPF inválido.');for(const k of ['fullname','birthDate','gender','rg','whatsapp','cep','street','number','neighborhood','city','state','courseId'])if(typeof data[k]!=='string'||!data[k].trim()||data[k].length>200)fail(400,`Preencha ${k}.`);
  if(typeof data.nacionalidade!=='string'||!data.nacionalidade.trim()||data.nacionalidade.length>100)fail(400,'Informe uma nacionalidade válida.');if(data.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(data.email))fail(400,'E-mail inválido.');const course=await db.collection('courses').doc(validId(data.courseId)).get();if(!course.exists)fail(400,'Curso inválido.');if(assisted&&!partnerAssisted&&course.data().ejaMode!=='prova-unica')fail(403,'Matrícula assistida disponível para a EJA Prova Única.');const polo=await publicEnrollmentPolo(db,course.id,course.data(),data.poloId);const isModular=course.data().nivel==='Supletivo'&&course.data().ejaMode==='modular';if(isModular&&![3,6,9].includes(data.ejaDurationMonths))fail(400,'Selecione uma duração válida para o EJA Modular: 3, 6 ou 9 meses.');if(isModular&&course.data().ejaStage!=='medio')fail(409,'O EJA Modular deve estar configurado para Ensino Médio.');if(isModular){const gate=await modularEnrollmentGate(db,validId(data.courseId),course.data());if(!gate.enrollmentEnabled)fail(409,'Matrícula EJA Modular ainda indisponível: cadastre e publique ao menos uma disciplina completa, com ementa, apostila, três videoaulas e avaliação.');}const partnerPlan=data.partnerId?await preparePartnerEnrollment(db,validId(data.partnerId),course.data(),data):null;const ejaContract=partnerPlan?null:await eja.prepareEnrollment(db,course.data(),data);if(!partnerPlan&&course.data().ejaMode==='prova-unica'&&!ejaContract)fail(409,'As condições de pagamento estão indisponíveis. Consulte a equipe SE7.');
  for(const value of Object.values(data))if(typeof value==='string'&&(value.length>1000||/[<>]/.test(value)))fail(400,'Texto de cadastro inválido.');
  const fields=['fullname','birthDate','gender','nacionalidade','cpf','rg','whatsapp','email','address','endereco','cep','street','number','neighborhood','city','state','courseId'];const s=Object.fromEntries(fields.filter(k=>typeof data[k]==='string').map(k=>[k,data[k].trim()]));Object.assign(s,studentAddressFields(resolveStudentAddress({cep:data.cep,street:data.street,number:data.number,neighborhood:data.neighborhood,city:data.city,state:data.state})));s.cpf=s.cpf.replace(/\D/g,'');if(isModular){s.ejaDurationMonths=data.ejaDurationMonths;s.ejaModularFinanceState='awaiting_plan_and_first_payment';}
  const ref=db.collection('students').doc();const uid=studentUid(ref.id),idx=db.collection('se7CpfIndex').doc(cpfKey(s.cpf));
  await db.runTransaction(async tx=>{const d=await tx.get(idx);if(d.exists)fail(409,'Já existe um cadastro com este CPF. Solicite ajuda à instituição.');tx.set(idx,{studentId:ref.id,pending:true});});
  try{await auth.createUser({uid,email:alias(ref.id),password:initialPassword,displayName:s.fullname});await claims(auth,uid,{role:'aluno',studentId:ref.id,portalVersion:0});
   const code=`MAT-${new Date().getFullYear()}-${ref.id.slice(-8).toUpperCase()}`;const enrollmentAt=new Date().toISOString();await db.runTransaction(async tx=>{const group=!partnerPlan&&course.data().ejaMode==='prova-unica'?await singleExamOnlineClass(tx,db,course.id):null;const source=((!assisted||partnerAssisted)?await partnerReferral(db,tx,data,course.data(),partnerPlan):null)||await enrollmentReferral(db,tx,data,course.data().ejaMode==='prova-unica');if(partnerPlan)await reservePartnerCharges(tx,db,source.partnerId,ref.id,partnerPlan.schedule);tx.set(ref,{...s,...source,...(partnerPlan?{partnerFinance:{choice:partnerPlan.choice,billingType:partnerPlan.billingType,paymentState:'pending'},controleEJA:{apostilaAtiva:false,provaAtiva:false}}:{}),poloId:polo.id,poloName:polo.name,code,dob:s.birthDate,classId:group?.id||'',status:'Ativo',documentos:{},attendance:{},enrollmentDate:enrollmentToday(),enrollmentRegisteredAt:enrollmentAt,academicEntry:group?planEntry({courseId:course.id,classId:group.id,enrollmentDate:enrollmentToday()}):{version:1,state:'awaiting_class',startDate:'',notTaken:[],planned:[]},se7AuthUid:uid,portalSessionVersion:0,createdAt:enrollmentAt,...(assisted?{portalMustChangePassword:true,portalTemporaryExpiresAt:new Date(Date.now()+86400000).toISOString()}: {})});writeReferral(tx,db,ref.id,source,s.fullname,enrollmentAt,ejaContract?.cashPaymentType==='PIX'?'pix':ejaContract?.paymentMode);});await idx.set({studentId:ref.id});if(!partnerPlan)await authorizeEnrollmentEmail(db,ref.id);const customToken=assisted?null:await auth.createCustomToken(uid,{role:'aluno',studentId:ref.id,portalVersion:0});if(ejaContract)await eja.initialize(db,ref.id,{...s,poloId:polo.id},ejaContract);if(!partnerPlan&&!ejaContract&&!isModular)await enrollmentAsaas.markNew(db,ref.id);try{if(!partnerPlan){await setConsent(db,ref.id,data.whatsappOptIn===true,{uid,role:'aluno'});await enrollmentNotifications(db,ref.id,{uid,role:'aluno'});}}catch{console.warn('SE7 WhatsApp: matrícula salva; notificação não concluída.');}return assisted?{student:{id:ref.id,code},temporaryPassword:initialPassword}:{customToken,ejaEnabled:!!ejaContract,student:{id:ref.id,...s,code}};
  }catch(e){await auth.deleteUser(uid).catch(()=>{});await ref.delete().catch(()=>{});await db.collection('se7EjaReferrals').doc(ref.id).delete().catch(()=>{});await db.collection('se7EjaContracts').doc(ref.id).delete().catch(()=>{});await idx.delete();throw e;}
 }
 if(action==='eja-consultant-profile-options'||action==='eja-consultant-profile-enter'){
  if(delegated)fail(403,'Use seu acesso original para escolher um perfil.');
  const employee=await identity(auth,db,req);
  await limits(db,req,'gateway:'+employee.uid);
  const consultantUid=await approvedLinkedConsultant(db,employee);
  if(action==='eja-consultant-profile-options')return {available:Boolean(consultantUid)};
  if(!consultantUid)fail(403,'Perfil de consultor indisponível ou ainda não aprovado pelo Master.');
  return {customToken:await auth.createCustomToken(consultantUid)};
 }
 const u=delegated||await identity(auth,db,req);req.se7AuditIdentity=u;if(u.role==='preceptor'&&action!=='session'&&!action.startsWith('internship-'))fail(403,'Acesso exclusivo ao ambiente de estágio.');await limits(db,req,'gateway:'+u.uid);
 if(u.role==='parceiro'&&action==='session')return {role:u.role,profile:{uid:u.uid,nome:u.profile.name,perfil:u.role}};
 if(action==='student-partner-invoices')return partnerStudentInvoices(db,u);
 if(['student-partner-charge-emit','student-partner-charge-sync'].includes(action)){
  if(delegated)fail(403,'Operação não permitida em sessão delegada.');
  if(!Number.isInteger(b.term))fail(400,'Parcela inválida.');
  return partnerStudentCharge(db,u,b.term,action.endsWith('-emit'),b.billingType);
 }
 if(action.startsWith('eja-partner-')){if(delegated)fail(403,'Operação não permitida em sessão delegada.');return partnerAction(db,auth,b,u);}
 if(u.role==='parceiro')fail(403,'Acesso exclusivo ao painel de parceiros.');
 if(action==='matriz-push-manual-payment'){
  if(!['master','financeiro'].includes(u.role))fail(403,'Acesso restrito.');
  const invoice=await db.collection('financeLogs').doc(validId(b.id)).get();
  const row=invoice.data();
  if(row?.dataPagamento&&!row.asaasPaymentId&&/^PAGO(?:$|\s*\()/i.test(row.status||'')){
   await publishMatrizPayment(db,auth,invoice.id+':'+row.dataPagamento,row);
  }
  return {ok:true};
 }
 if(action==='student-maintenance-read'||action==='student-maintenance-save'){
  master(u);
  return action==='student-maintenance-read' ? readMaintenance(db) : saveMaintenance(db,b,u.uid);
 }
 if(action.startsWith('matriz-push-'))return matrizPushAction(db,b,u);
 if(u.role==='consultor'&&action==='session')return {role:u.role,profile:{uid:u.uid,nome:u.profile.name,perfil:u.role,photo:u.profile.photo||''}};
 if(action==='eja-consultant-preview')return consultantPreview(db,b,u);
 if(action.startsWith('eja-consultant-artwork-'))return consultantArtworkAction(db,b,u);
 if(action.startsWith('eja-consultant-'))return consultantAction(db,b,u);
 if(u.role==='consultor')fail(403,'Acesso exclusivo ao painel do consultor.');
 if(action==='portal-admin'){
  if(b.operation==='open')return portalAdmin.openAccess(db,b,u);
  if(b.operation==='close')return portalAdmin.closeAccess(db,b,u);
  const ctx=await portalAdmin.accessContext(db,b,u);req.se7PortalAdmin={studentId:ctx.id,accessId:b.accessId,action:b.operation==='read'?'Consulta '+b.collection:b.operation==='bootstrap'?'Atualizou dados do portal':b.callAction};
  if(b.operation==='bootstrap')return portalAdmin.bootstrap(db,ctx);
  if(b.operation==='read')return portalAdmin.readPortal(db,b,ctx);
  if(b.operation!=='call')fail(400,'Operação inválida.');const inner=portalAdmin.allowedCall(ctx,b);
  try{return await dispatchOperation({auth,db},{...req,headers:req.headers,socket:req.socket},inner,ctx.user);}finally{req.se7AuditIdentity=u;}
 }
 if(['staff-profile-get','staff-profile-save'].includes(action))return staffProfile(db,auth,b,u);
 if(action.startsWith('collaborator-duplicates-'))return collaboratorDuplicates(db,b,u);
 if(action.startsWith('collaborator-access-'))return collaboratorAccess(db,auth,b,u);
 if(action==='collaborator-state'){master(u);const id=validId(b.id),ref=db.collection('teachers').doc(id);if(typeof b.active!=='boolean')fail(400,'Situação inválida.');const accounts=await db.collection('se7Staff').where('teacherId','==',id).get();if(accounts.docs.some(d=>d.id===u.uid||d.id===process.env.SE7_MASTER_UID))fail(400,'Não é permitido bloquear o Master.');await db.runTransaction(async tx=>{const t=await tx.get(ref);const entries=await Promise.all(accounts.docs.map(d=>tx.get(db.collection('se7Staff').doc(d.id))));if(!t.exists||t.data().deletedAt)fail(404,'Colaborador não encontrado.');tx.update(ref,{active:b.active,...employmentPatch(t.data(),b.active)});entries.forEach((s,i)=>{const a=s.data();tx.update(db.collection('se7Staff').doc(accounts.docs[i].id),{disabled:!b.active||a.accessAuthorized===false||a.disabled&&!a.disabledByCollaborator,disabledByCollaborator:!b.active&&a.accessAuthorized!==false});});});for(const d of accounts.docs){const s=await db.collection('se7Staff').doc(d.id).get();await auth.updateUser(d.id,{disabled:s.data().disabled});await auth.revokeRefreshTokens(d.id);}return {ok:true};}
 if(['collaborator-delete-preview','collaborator-delete'].includes(action))return collaboratorDelete(db,auth,b,u);
 if(action==='collaborator-remuneration-get'){master(u);const id=validId(b.id),[t,r,plans]=await Promise.all([db.collection('teachers').doc(id).get(),db.collection('teacherPaymentRates').doc(id).get(),db.collection('se7ExpensePlans').where('employeeId','==',id).get()]);if(!t.exists||t.data().deletedAt)fail(404,'Colaborador não encontrado.');const legacy=r.data()?.valorHora??t.data().valorHora??t.data().valorHoraAula??0;return {history:t.data().compensationHistory||[],legacyHourly:legacy,legacySalary:plans.docs.filter(d=>!d.data().deletedAt).map(d=>({amountCents:d.data().amountCents,dueDay:d.data().dueDay}))[0]||null};}
 if(['employee-point-list','employee-point-save','employee-point-special-save','employee-point-location-get','employee-point-location-save'].includes(action))return employeePoint(db,b,u);
 if(['employee-point-mine','employee-point-location-check','employee-point-punch','employee-point-history','employee-point-preview'].includes(action)){
  if(delegated)fail(403,'Disponível somente no acesso original.');
  const result=await employeePunch(db,b,u);
  if(action==='employee-point-punch'){
   await publishEmployeePunch(db,auth,u.profile?.teacherId,b.requestId,result.mark);
  }
  return result;
 }
 if(action==='collaborator-save')return saveCollaborator(db,b,u,{auth});
 if(action.startsWith('renegotiation-')){await limits(db,req,'asaas-bulk:renegotiation:'+u.uid);return renegotiations(db,b,u);}
 if(action==='agreement-reject')return rejectAgreement(db,b,u);
 if(['internship-student-term-file-get','internship-student-term-file-upload'].includes(action))return studentTermFiles(db,b,u);
 if(action==='internship-student-term-billing-step')return stepInternshipBilling(db,b.cycleId,u);
 if(action==='internship-student-term-billing-start')return startInternshipBilling(db,b.id,u);
 if(action.startsWith('internship-student-term-'))return studentTerms(db,b,u);
 if(['internship-agreement-file-upload','internship-agreement-file-get'].includes(action))return agreementFiles(db,b,u);
 if(['internship-agreement-term-preview','internship-agreement-term-issue','internship-agreement-term-history'].includes(action))return agreementTerm(db,b,u);
 if(action.startsWith('internship-agreement-'))return internshipAgreements(db,b,u);
 if(action.startsWith('internship-contract-')||action.startsWith('internship-preceptor-document-'))return preceptorContracts(db,b,u);
 if(action.startsWith('internship-payroll-'))return preceptorPayment(db,b,u);
 if(action.startsWith('internship-document-'))return internshipDocuments(db,b,u);
 if(action.startsWith('internship-'))return internships(db,b,u,{auth});
 if(action.startsWith('expenses-'))return expenses(db,b,u);
 if(action==='documents-review')return reviewDocument(db,b,u);
 if(action==='documents-submit'){if(!['master','secretaria'].includes(u.role))fail(403,'Acesso restrito.');return submitDocument(db,b,u);}
 if(action.startsWith('materials-'))return materials(db,b,u);
 if(action==='annual-statements')return annualAction(db,b,u);
 if(action==='payroll-report-issue')return issuePayrollReport(db,b,u);
 if(['payroll-save','payroll-reverse'].includes(action))return dispatchPayment(db,b,u);
 if(action.startsWith('payroll-receipt-'))return dispatchReceipt(db,b,u);
 if(action==='student-avatar-save')return saveStudentAvatar(db,b,u);
 if(action==='student-technical-release')return studentTechnicalRelease(db,b,u);
 if(action==='eja-single-class-reconcile'){
  if(u.role!=='master')fail(403,'Acesso restrito ao master.');
  return reconcileSingleExamClass(db,b.studentId);
 }
 if(action==='eja-enrollment-save')return saveEjaEnrollment(db,b,u);
 if(action.startsWith('eja-')&&!action.startsWith('eja-modular-')&&!['eja-certificate-upload','eja-certificate-file-get','eja-certificate-status','eja-certificate-readiness','eja-financial-transition-open','eja-financial-transition-review','eja-financial-transition-note'].includes(action))return eja.dispatch(db,b,u);
 if(['attendance-justification-save','attendance-justification-get','attendance-justification-list','attendance-justification-decide'].includes(action))return attendanceJustification(polos.scopedDatabase(db,u),b,u);
 if(action==='lesson-realization-save')return saveLessonRealization(db,b,u);
 if(action.startsWith('census-'))return schoolCensus(db,b,u);
 if(action==='audit-clear')return clearAudit(db,b,u);
 if(action==='polo-catalog')return polos.catalog(db,u);
 if(action==='polo-state')return polos.setActive(db,b,u);
 if(action==='polo-save')return polos.save(db,b,u);
 if(action==='polo-bind')return polos.bind(db,b,u);
 if(action==='polo-student')return polos.assignStudent(db,b,u);
 if(action==='academic-register')return academicRegister(db,b,u);
 if(!['session','profile-name','profile-save','audit-event'].includes(action))db=polos.scopedDatabase(db,u);

 if(action==='audit-event'){
  if(!['master','secretaria','professor','financeiro','totem'].includes(u.role))fail(403,'Acesso restrito.');
  if(typeof b.acao!=='string'||!b.acao.trim()||b.acao.length>2000||typeof b.modulo!=='string'||!b.modulo.trim()||b.modulo.length>120)fail(400,'Registro de auditoria inválido.');
  if(!browserMutation(b.acao))return {ok:true,ignored:true};
  await limits(db,req,'audit:'+u.uid);const now=new Date();await db.collection('systemLogs').add({dataHora:now.toLocaleString('pt-BR',{timeZone:'America/Fortaleza'}),createdAt:now.toISOString(),usuario:u.profile?.nome||u.name||u.email||u.uid,perfil:u.role.toUpperCase(),modulo:b.modulo.trim(),acao:b.acao.trim(),actorUid:u.uid,origem:'atividade do navegador'});return {ok:true};
 }
 if(action==='transfer-authorization-request')return documentAuthorizations.request(db,b,u);
 if(action==='transfer-authorization-list')return documentAuthorizations.list(db,b,u);
 if(action==='transfer-authorization-decide')return documentAuthorizations.decide(db,b,u);
 if(action==='academic-financial-statement')return academicDocuments.financialStatement(db,b,u);
 if(action==='eja-certificate-upload'||action==='eja-certificate-file-get'){
  const upload=action==='eja-certificate-upload';
  if(upload?!['master','secretaria'].includes(u.role):!['master','secretaria','aluno'].includes(u.role))fail(403,'Acesso não autorizado.');
  const id=validId(u.role==='aluno'?u.studentId:b.studentId);
  const snap=await db.collection('students').doc(id).get();
  if(!snap.exists)fail(404,'Aluno não encontrado.');
  if(u.role!=='aluno')polos.assertStudent(u,snap.data());
  const course=await db.collection('courses').doc(validId(snap.data().courseId)).get();
  if(!course.exists||!isSingleExam(course.data())&&!/eja|supletivo/i.test(String(course.data().name||'')))fail(403,'Disponível somente para a EJA.');
  if(u.role==='aluno'&&snap.data().portalMustChangePassword)fail(403,'Atualize sua senha antes de consultar documentos.');
  const kind=String(b.kind||'');
  if(!['diploma','historico'].includes(kind))fail(400,'Tipo de documento inválido.');
  // Firestore privado: os chunks nao sao acessiveis pelo SDK do navegador.
  // Tamanho abaixo de 1 MiB/documento; armazenamento sem Firebase Storage.
  const CHUNK_SIZE=192*1024;
  const ref=db.collection('se7EjaCertificates').doc(id);
  if(upload){
   const base64=b.base64;
   if(typeof base64!=='string'||base64.length>2800000||! /^[A-Za-z0-9+/]+={0,2}$/.test(base64))fail(400,'Arquivo PDF inválido.');
   const bytes=Buffer.from(base64,'base64');
   if(bytes.toString('base64')!==base64)fail(400,'Codificação do PDF inválida.');
   if(bytes.length<5||bytes.length>2097152||bytes.subarray(0,5).toString()!=='%PDF-')fail(400,'Envie um PDF de até 2 MB.');
   if(!/%%EOF\s*$/.test(bytes.subarray(Math.max(0,bytes.length-2048)).toString('latin1')))fail(400,'PDF incompleto ou inválido.');
   const digest=createHash('sha256').update(bytes).digest('hex');
   const chunks=[];
   for(let offset=0;offset<bytes.length;offset+=CHUNK_SIZE)chunks.push(bytes.subarray(offset,offset+CHUNK_SIZE));
   if(chunks.length<1||chunks.length>11)fail(400,'Arquivo PDF excede o limite.');
   const previous=(await ref.get()).data()?.[kind]||null;
   if(previous?.sha256===digest&&previous?.storage==='firestore-chunks')
    return {ok:true,duplicate:true,kind,sha256:digest,size:bytes.length,availableToStudent:false};
   const now=new Date().toISOString();
   // Caminho imutavel por hash: uploads concorrentes nunca alteram os bytes publicados.
   const chunkRef=ref.collection('privatePdf').doc(kind+'_'+digest);
   const batch=db.batch();
   chunks.forEach((chunk,index)=>batch.set(chunkRef.collection('chunks').doc(String(index).padStart(3,'0')),{data:chunk.toString('base64'),index,size:chunk.length}));
   batch.set(chunkRef,{kind,sha256:digest,size:bytes.length,count:chunks.length,createdAt:now});
   batch.set(ref,{studentId:id,[kind]:{storage:'firestore-chunks',sha256:digest,size:bytes.length,count:chunks.length,uploadedAt:now,uploadedBy:u.uid},updatedAt:now},{merge:true});
   batch.set(ref.collection('history').doc(),{action:'upload',kind,at:now,by:u.uid,sha256:digest,size:bytes.length,previousSha256:previous?.sha256||null});
   await batch.commit();
   return {ok:true,kind,sha256:digest,size:bytes.length,availableToStudent:false};
  }
  const record=(await ref.get()).data()||{},file=record[kind];
  if(!file?.sha256||!/^[a-f0-9]{64}$/.test(file.sha256)||file.storage!=='firestore-chunks'||!Number.isInteger(file.count)||file.count<1||file.count>11)fail(404,'Documento não publicado.');
  if(u.role==='aluno'){
   const eligibility=await dispatchOperation({auth,db},req,{action:'eja-certificate-status'},u);
   if(!eligibility.diplomaAvailable||!eligibility.historyAvailable)fail(403,'Documento bloqueado até a confirmação de todos os requisitos.');
  }
  const chunkRef=ref.collection('privatePdf').doc(kind+'_'+file.sha256);
  const metadata=(await chunkRef.get()).data();
  if(!metadata||metadata.sha256!==file.sha256||metadata.size!==file.size||metadata.count!==file.count)fail(409,'Metadados do documento não conferem.');
  const parts=await Promise.all(Array.from({length:file.count},(_,i)=>chunkRef.collection('chunks').doc(String(i).padStart(3,'0')).get()));
  if(parts.some((doc,i)=>!doc.exists||doc.data().index!==i||typeof doc.data().data!=='string'))fail(409,'Arquivo incompleto.');
  const bytes=Buffer.concat(parts.map(doc=>Buffer.from(doc.data().data,'base64')));
  if(bytes.length<5||bytes.length>2097152||bytes.subarray(0,5).toString()!=='%PDF-'||bytes.length!==file.size||createHash('sha256').update(bytes).digest('hex')!==file.sha256)fail(409,'Integridade do documento não confirmada.');
  return {kind,mime:'application/pdf',base64:bytes.toString('base64'),sha256:file.sha256};
 }
 if(action==='eja-certificate-status'||action==='eja-certificate-readiness'){
  const staff=action==='eja-certificate-readiness';
  if(staff?!['master','secretaria'].includes(u.role):u.role!=='aluno')fail(403,'Acesso não autorizado.');
  const id=validId(staff?b.studentId:u.studentId);
  const snap=await db.collection('students').doc(id).get();
  if(!snap.exists)fail(404,'Aluno não encontrado.');
  const student=snap.data();
  if(staff)polos.assertStudent(u,student);
  const courseSnap=await db.collection('courses').doc(validId(student.courseId)).get();
  if(!courseSnap.exists)fail(409,'Curso não encontrado.');
  const course=courseSnap.data();
  if(!isSingleExam(course)&&!/eja|supletivo/i.test(String(course.name||'')))fail(403,'Disponível somente para a EJA.');
  const mandatory=['rg_cnh','cpf','comprovante_residencia','certidao_nasc_cas'];
  const documents=student.documentos||{};
  const pending=mandatory.filter(type=>documents[type]?.status!=='Aprovado');
  const concluded=/^(conclu[ií]do|conclu[ií]da|formado|formada)$/i.test(String(student.status||'').trim());
  const attempt=(await db.collection('se7EjaAttempts').doc(id).get()).data()||{};
  const examReviewComplete=attempt.state==='finished'&&attempt.approved===true&&Number(attempt.grade)>=5&&Number.isInteger(attempt.total)&&attempt.total>0&&Number.isInteger(attempt.correct)&&attempt.correct*2>=attempt.total&&Array.isArray(attempt.zeradas)&&attempt.zeradas.length===0;
  const academicReviewComplete=examReviewComplete;
  // A aprovacao oficial da prova EJA confirma automaticamente a etapa academica.
  // O status cadastral da matricula (por exemplo, Ativo) nao deve bloquear a conclusao.
  const contract=(await db.collection('se7EjaContracts').doc(id).get()).data();
  const installments=await Promise.all([1,2].map(n=>db.collection('financeLogs').doc('eja_'+id+'_'+n).get()));
  const settled=record=>record.exists&&record.data().ejaManaged===true&&!!record.data().asaasPaymentId&&['RECEIVED','CONFIRMED','RECEIVED_IN_CASH'].includes(String(record.data().asaasStatus||''));
  // Legado anterior ao Asaas: considerar exclusivamente cobrancas existentes, todas
  // quitadas com baixa manual registrada. Nao confundir ausencia de boletos com quitacao.
  let legacyManualFinancialComplete=false;
  if(!contract){
   const [byStudent,byAluno]=await Promise.all([
    db.collection('financeLogs').where('studentId','==',id).get(),
    db.collection('financeLogs').where('alunoId','==',id).get()
   ]);
   const records=[...new Map([...byStudent.docs,...byAluno.docs].map(doc=>[doc.id,doc])).values()];
   const charges=records.filter(doc=>{
    const v=doc.data();
    return !v.renegotiationId&&!/PROPOSTA|ACORDO|TERMO/i.test(String(v.description||v.descricao||''))&&
     !/CANCELADO|ESTORNADO|NEGOCIADO/i.test(String(v.status||''))&&
     (v.date||v.vencimento||v.dueDate)&&
     (v.valor!==undefined||v.value!==undefined||v.amount!==undefined||v.total!==undefined);
   });
   legacyManualFinancialComplete=charges.length>0&&charges.length<=300&&charges.every(doc=>{
    const v=doc.data();
    return /^PAGO(?:\s*\((?:Baixa Manual|Cart[aã]o)\))?$/i.test(String(v.status||'').trim())&&
      /^\d{2}\/\d{2}\/\d{4}$/.test(String(v.dataPagamento||''));
   });
  }
  const financialReviewComplete=(!!contract&&contract.paymentState==='confirmed'&&settled(installments[0])&&(!contract.secondCents||settled(installments[1])))||legacyManualFinancialComplete;
  // Conclusao da matricula EJA: tres verificacoes independentes, sem exigir PDFs.
  // Somente uma matricula ativa pode ser promovida; nao reabrir/corrigir status cancelados.
  const graduationEligible=examReviewComplete&&pending.length===0&&financialReviewComplete;
  let academicStatus=String(student.status||'');
  let automaticallyConcluded=false;
  if(graduationEligible&&/^ativ[oa]$/i.test(academicStatus.trim())){
   await db.runTransaction(async tx=>{
    const current=await tx.get(db.collection('students').doc(id));
    if(!current.exists)return;
    const data=current.data()||{};
    if(!/^ativ[oa]$/i.test(String(data.status||'').trim()))return;
    // Nao promover caso documentos tenham mudado entre a leitura e a transacao.
    if(mandatory.some(type=>data.documentos?.[type]?.status!=='Aprovado'))return;
    tx.update(db.collection('students').doc(id),{
     status:'Concluído',
     ejaConcludedAt:new Date().toISOString(),
     ejaConclusionSource:'automatic_eja_validation'
    });
    automaticallyConcluded=true;
   });
   if(automaticallyConcluded)academicStatus='Concluído';
  }

  const certificate=(await db.collection('se7EjaCertificates').doc(id).get()).data()||{};
  const documentsUploaded={diploma:!!certificate.diploma?.sha256,historico:!!certificate.historico?.sha256};
  let filesVerified=false;
  if(documentsUploaded.diploma&&documentsUploaded.historico){
   try{
    const checks=await Promise.all(['diploma','historico'].map(async kind=>{
     const file=certificate[kind];
     if(file?.storage!=='firestore-chunks'||!/^[a-f0-9]{64}$/.test(String(file.sha256||''))||!Number.isInteger(file.count)||file.count<1||file.count>11||file.size>2097152)return false;
     const pdfRef=db.collection('se7EjaCertificates').doc(id).collection('privatePdf').doc(kind+'_'+file.sha256);
     const [metadata,...chunks]=await Promise.all([pdfRef.get(),...Array.from({length:file.count},(_,i)=>pdfRef.collection('chunks').doc(String(i).padStart(3,'0')).get())]);
     if(!metadata.exists||metadata.data().sha256!==file.sha256||metadata.data().size!==file.size||metadata.data().count!==file.count||chunks.some((doc,i)=>!doc.exists||doc.data().index!==i))return false;
     const bytes=Buffer.concat(chunks.map(doc=>Buffer.from(doc.data().data||'','base64')));
     return bytes.length===file.size&&bytes.subarray(0,5).toString()==='%PDF-'&&createHash('sha256').update(bytes).digest('hex')===file.sha256;
    }));
    filesVerified=checks.every(Boolean);
   }catch{filesVerified=false;}
  }
  const blockers=[];
  if(!academicReviewComplete)blockers.push('Conclusão acadêmica pendente: prova EJA não aprovada ou não concluída');
  if(pending.length)blockers.push('Documentação obrigatória incompleta');
  if(!academicReviewComplete||!examReviewComplete)blockers.push('Avaliações e conclusão aguardam validação acadêmica integral');
  if(!financialReviewComplete)blockers.push('Situação financeira aguardando validação');
  if(!filesVerified)blockers.push('Diploma e Histórico Escolar ainda não verificados no armazenamento seguro');
  const ready=academicReviewComplete&&examReviewComplete&&financialReviewComplete&&pending.length===0&&filesVerified;
  const state=ready?'disponivel':!examReviewComplete?'pendencia_avaliacao':pending.length?'pendencia_documental':!financialReviewComplete?'pendencia_financeira':'aguardando_publicacao';
  const message=state==='aguardando_conclusao'?'Aguardando conclusão acadêmica.':state==='pendencia_documental'?'Aguardando regularização dos documentos obrigatórios.':state==='pendencia_avaliacao'?'Aguardando aprovação na prova EJA.':state==='pendencia_financeira'?'Aguardando quitação das mensalidades EJA.':'Aguardando publicação e validação final pela instituição.';
  if(!staff)return {state,message:ready?'Diploma e Histórico Escolar disponíveis.':message,diplomaAvailable:ready,historyAvailable:ready,documentsUploaded};
  return {studentId:id,state,message,academicStatus:academicStatus||'Não informado',automaticallyConcluded,graduationEligible,academicConclusionConfirmed:academicReviewComplete,documentsRequired:mandatory.length,documentsObserved:mandatory.filter(type=>!!documents[type]).length,documentsPending:pending,documentReviewComplete:pending.length===0,academicReviewComplete,financialReviewComplete,examReviewComplete,filesVerified,documentsUploaded,uploadEnabled:true,authorizationEnabled:false,automaticReleaseEnabled:ready,blockers,reason:'A liberação automática exige a confirmação integral dos critérios pelo servidor.'};
 }
 if(action==='diploma-check')return diplomaIssuance.check(db,b,u);
 if(action==='diploma-draft-save')return diplomaIssuance.saveDraft(db,b,u);
 if(action==='diploma-authorize')return diplomaIssuance.authorize(db,b,u,auth,authPassword);
 if(action==='diploma-print-record')return diplomaIssuance.recordPrint(db,b,u);
 if(action==='financial-agreement-document-issue'){const {issue}=await import('../server/financial-document-validation.mjs');return issue(db,b,u);}
 if(action==='academic-document-issue')return academicDocuments.issue(db,b,u);
 if(action==='academic-document-revoke')return academicDocuments.revoke(db,b,u);
 if(action==='eja-modular-exam')return modularExamAction(db,b,u);
 if(action==='eja-modular-materials')return modularMaterialsAction(db,b,u);
 if(action==='eja-modular-readiness')return modularReadinessAction(db,b,u);
 if(action==='eja-modular-academic-monitor')return modularAcademicMonitorAction(db,b,u);
 if(action==='eja-modular-tuition')return modularTuitionAction(db,b,u);
 if(action==='eja-modular-bind-first-payment')return modularBindFirstPayment(db,b,u);
 if(action==='eja-modular-finance-plan')return modularFinancePlanAction(db,b,u);
 if(action==='eja-modular-student-snapshot')return modularStudentSnapshotAction(db,b,u);
 if(action==='eja-modular-student-materials')return modularStudentMaterialsAction(db,b,u);
 if(action==='eja-modular-student-activity')return modularStudentActivityAction(db,b,u);
 if(action==='eja-modular-student-exam')return modularStudentExamAction(db,b,u);
 if(action==='course-save')return saveCourseConfiguration(db,b,u);
 if(action==='eja-financial-transition-review'){master(u);const studentId=validId(b.studentId);const [transition,student,invoices]=await Promise.all([db.collection('se7EjaFinancialTransitions').doc(studentId).get(),db.collection('students').doc(studentId).get(),db.collection('se7AsaasInvoices').where('studentId','==',studentId).limit(100).get()]);if(!transition.exists)fail(404,'Nenhuma revisão financeira registrada.');return {transition:transition.data(),student:student.exists?{fullname:student.data().fullname||student.data().name||'',courseId:student.data().courseId}:null,invoices:invoices.docs.map(doc=>({id:doc.id,amount:doc.data().value??doc.data().amount??null,status:doc.data().status||doc.data().paymentStatus||'Não informado',dueDate:doc.data().dueDate||'',description:doc.data().description||'',asaasId:doc.data().asaasId||doc.data().paymentId||''}))};}
 if(action==='eja-financial-transition-note'){master(u);const studentId=validId(b.studentId),note=String(b.note||'').trim();if(note.length>2000)fail(400,'Observação muito longa.');const ref=db.collection('se7EjaFinancialTransitions').doc(studentId),snap=await ref.get();if(!snap.exists||snap.data().status!=='awaiting_review')fail(409,'Revisão financeira não está pendente.');await ref.update({reviewNote:note,reviewedAt:new Date().toISOString(),reviewedBy:u.uid||u.email||'master'});return {saved:true};}
 if(action==='class-admissions')return setClassAdmissions(db,validId(b.id),b.open,u);
 if(action==='class-whatsapp-admin')return readClassWhatsAppForMaster(db,u,b.classId);
 if(action==='class-whatsapp-invite')return readClassWhatsAppForStudent(db,u);
 if(action==='class-save')return saveClass(db,{...b,id:b.id?validId(b.id):undefined,courseId:validId(b.courseId)},u);
 if(action==='class-online-ensure')return saveClass(db,{courseId:validId(b.courseId),poloId:validId(b.poloId),autoOnline:true},u);
 if(action==='academic-entry-migrate')return academicIngress.migrate(db,(Array.isArray(b.studentIds)?b.studentIds:[]).map(validId),u);
 if(action==='academic-entry-plan')return academicIngress.refresh(db,validId(b.studentId),u,b.enrollmentDate);
 if(action.startsWith('enrollment-asaas-')){if(!['master','secretaria','financeiro'].includes(u.role))fail(403,'Acesso restrito.');if(action==='enrollment-asaas-list')return enrollmentAsaas.list(db,u);const id=validId(b.studentId);if(action==='enrollment-asaas-start')return enrollmentAsaas.start(db,id,u);if(action==='enrollment-asaas-step')return enrollmentAsaas.step(db,id,u);if(action==='enrollment-asaas-status')return enrollmentAsaas.status(db,id);if(action==='enrollment-asaas-retry')return enrollmentAsaas.retry(db,id,u);fail(400,'Operação inválida.');}
 if(action.startsWith('exam-')){if(['exam-save','exam-scan-preview','exam-scan-saved','exam-scan-commit','exam-bind','exam-print','exam-reprint-authorize','exam-attendance-authorize'].includes(action))await limits(db,req,'asaas-bulk:exams:'+u.uid);return exams.dispatch(db,auth,b,u);}
 if(action==='portal-preview')return portalPreview(db,b,u);
 if(action.startsWith('notices-')){
  if(action==='notices-catalog')return notices.catalog(db,u);
  if(action==='notices-get')return notices.getNotice(db,b.id,u);
  if(action==='notices-save'){await limits(db,req,'notices-save:'+u.uid);return notices.save(db,b,u);}
  if(action==='notices-delete')return notices.remove(db,b,u);
  if(action==='notices-feed')return notices.feed(db,u);
  if(action==='notices-open')return notices.studentNotice(db,b,u);
  if(action==='notices-read')return notices.studentNotice(db,b,u,true);
  fail(400,'Operação de aviso desconhecida.');
 }
 if(action==='finance-batch-preview'||action==='finance-batch-commit'){await limits(db,req,'asaas-bulk:finance-batch:'+u.uid);return action==='finance-batch-preview'?financeBatch.preview(db,b,u):financeBatch.commit(db,b,u);}
 if(action.startsWith('email-')){
  if(u.role==='professor'&&['email-save-grade','email-save-attendance','email-grade','email-attendance','email-list','email-pending'].includes(action))fail(403,'Use o ambiente dedicado do professor.');
  if(action==='email-delete-grade'){await limits(db,req,'asaas-bulk:email-save:'+u.uid);return mail.deleteGrade(db,b,u);}
  if(action==='email-save-grade'){const st=await db.collection('students').doc(validId(b.studentId)).get(),t=await db.collection('teachers').doc(validId(b.teacherId)).get();if(!st.exists||!st.data().poloId||!t.exists||!(t.data().poloIds||[]).includes(st.data().poloId))fail(403,'Confira o polo do aluno e o vínculo do professor ao polo.');polos.assertStudent(u,st.data());await limits(db,req,'asaas-bulk:email-save:'+u.uid);return mail.saveGradeWithEmail(db,b,u);}
  if(action==='email-save-attendance'){const poloId=await attendancePolo(db,b,u);b={...b,poloId};await limits(db,req,'asaas-bulk:email-save:'+u.uid);return mail.saveAttendanceWithEmail(db,b,u);}
  if(action==='email-enrollment-status')return mail.enrollmentStatus(db,validId(b.studentId),u);
  if(action==='email-enrollment')return mail.enrollmentEmail(db,b.studentId,u);
  if(action==='email-list')return mail.listEmails(db,u);
  if(action==='email-pending')return mail.pendingEmails(db,u,{preview:b.preview===true});
  if(action==='email-config'){if(!['master','secretaria'].includes(u.role))fail(403,'Acesso restrito.');return mail.emailConfig();}
  if(action==='email-send'){await limits(db,req,'email-send:'+u.uid);return mail.sendEmail(db,b.id,u);}
  if(action==='email-attendance'){await limits(db,req,'asaas-bulk:email-events:'+u.uid);return mail.attendanceEmail(db,b.recordId,u);}
  if(action==='email-grade'){await limits(db,req,'asaas-bulk:email-events:'+u.uid);return mail.gradeEmail(db,b.studentId,b.subjectId,u);}
  if(action==='email-documents'){if(u.role!=='aluno')fail(403,'Acesso restrito ao aluno.');return mail.documentsEmail(db,u.studentId);}
  fail(400,'Operação de e-mail desconhecida.');
 }
 if(action==='enrollment-finance-local'){if(!['master','secretaria','financeiro','aluno'].includes(u.role))fail(403,'Acesso restrito.');const studentId=u.role==='aluno'?u.studentId:validId(b.studentId);await limits(db,req,'asaas-bulk:history:'+u.uid);const history=await asaas.syncPaidHistory(db,studentId,u);if(!history.safe)return {cancelled:0,warning:history.warning,paymentReview:history};return {...await reviewLocal(db,studentId,u),paymentReview:history};}
 if(action==='enrollment-finance-list'||action==='enrollment-finance-cancel'){if(!['master','secretaria','financeiro'].includes(u.role))fail(403,'Acesso restrito.');await limits(db,req,'asaas-bulk:'+u.uid);return action==='enrollment-finance-list'?asaas.cancellationInvoices(db,validId(b.studentId),u):asaas.cancelEnrollmentInvoice(db,validId(b.invoiceId),u);}
 if(typeof action==='string'&&action.startsWith('asaas-')){
  const finance=['master','financeiro'].includes(u.role);
  if(!finance&&u.role!=='aluno')fail(403,'Acesso restrito ao financeiro.');
  if(u.role==='aluno'&&u.student.portalMustChangePassword)fail(403,'Troque sua senha antes de consultar pagamentos.');
  if(action==='asaas-invoices')return asaas.invoices(db,u.role==='aluno'?u.studentId:validId(b.studentId));
  if(action==='asaas-payment')return asaas.paymentDetails(db,validId(b.invoiceId),u,b.mode);
  if(action.startsWith('asaas-card-installment-')){await limits(db,req,'card:'+u.uid);if(action==='asaas-card-installment-quote')return installmentQuote(db,b,u);if(action==='asaas-card-installment-pay')return installmentPay(db,b,u,req);if(action==='asaas-card-installment-status')return installmentStatus(db,b,u);fail(400,'Operação inválida.');}
  if(action==='asaas-card-prepare'||action==='asaas-card-pay'){await limits(db,req,'card:'+u.uid);return action==='asaas-card-prepare'?cardPrepare(db,b,u):cardPay(db,b,u,req);}
  if(!finance)fail(403,'Aluno não pode emitir ou alterar cobranças.');
  if(action.startsWith('asaas-replacement-')){await limits(db,req,'asaas-bulk:replacement:'+u.uid);if(action==='asaas-replacement-candidates')return replacement.candidates(db,validId(b.invoiceId),u);if(action==='asaas-replacement-preview')return replacement.preview(db,b,u);if(action==='asaas-replacement-commit')return replacement.commit(db,b,u);fail(400,'Operação de substituição desconhecida.');}
  if(action==='asaas-config')return asaas.config();
  if(action==='asaas-bulk-preview'||action==='asaas-bulk-commit'||action==='asaas-bulk-sync'){
   await limits(db,req,'asaas-bulk:'+u.uid);
   if(action==='asaas-bulk-sync')return asaas.reconcile(db,validId(b.invoiceId));
   return action==='asaas-bulk-preview'?asaasBulk.preview(db,validId(b.studentId),u):asaasBulk.commitOne(db,b.planId,validId(b.invoiceId),u);
  }
  await limits(db,req,'asaas:'+u.uid);
  if(action==='asaas-check'){await asaas.api('/customers?limit=1');return {ok:true,environment:'production'};}
  if(action==='asaas-link-customer')return asaas.linkCustomer(db,validId(b.studentId),b.customerId||'',u);
  if(action==='asaas-candidates')return asaas.candidates(db,validId(b.invoiceId));
  if(action==='asaas-emit')return asaas.emit(db,validId(b.invoiceId),b.billingType,u);
  if(action==='asaas-import')return asaas.importPayment(db,validId(b.invoiceId),b.paymentId,u);
  if(action==='asaas-reconcile')return asaas.recover(db,validId(b.invoiceId));
  fail(400,'Operação Asaas desconhecida.');
 }
 if(action==='whatsapp-consent'){
  if(!['master','secretaria','aluno'].includes(u.role))fail(403,'Acesso restrito.');
  const id=u.role==='aluno'?u.studentId:validId(b.id);if(u.role==='aluno'&&b.id&&b.id!==id)fail(403,'Aluno inválido.');
  return setConsent(db,id,b.optIn,u);
 }
 if(action==='whatsapp-enrollment'||action==='whatsapp-exam'){
  if(!['master','secretaria'].includes(u.role))fail(403,'Acesso restrito.');await limits(db,req,'whatsapp:'+u.uid);
  return action==='whatsapp-enrollment'?enrollmentNotifications(db,validId(b.id),u):examNotification(db,validId(b.id),u);
 }
 if(['whatsapp-config','whatsapp-list','whatsapp-check','whatsapp-test','whatsapp-retry'].includes(action)){
  master(u);if(action==='whatsapp-config')return waConfig();if(action==='whatsapp-list')return listMessages(db);
  if(action==='whatsapp-check')return checkConnection();await limits(db,req,'whatsapp:'+u.uid);
  if(action==='whatsapp-test')return centralTest(db,u);return sendJob(db,validId(b.id));
 }
 if(action==='profile-save')return saveProfile(db,auth,b,u);
 if(action==='session'){
  if(u.role==='preceptor')return {role:u.role,profile:{...u.profile,uid:u.uid,preceptorId:u.preceptorId,mustChangePassword:u.mustChangePassword}};
  if(u.role==='aluno'){
   let update={};
   if(!u.student.classId&&!u.student.partnerId){
    try{update=await reconcileSingleExamClass(db,u.studentId);}
    catch(error){if(error.status!==409)throw error;}
   }
   return {profile:{id:u.studentId,...publicStudent({...u.student,...update})},role:u.role};
  }
  if(u.role==='master')await claims(auth,u.uid,{role:'master'});
  const account=await auth.getUser(u.uid);
  const ownProfile=await readProfile(db,u.uid);
  const storedName=account.displayName||u.profile?.nome||'';
  const nome=storedName&&!storedName.includes('@')?storedName:({master:'Master',secretaria:'Secretaria',professor:'Professor',financeiro:'Financeiro',totem:'Totem'}[u.role]||'Usuário');
  return {profile:{...ownProfile,uid:u.uid,email:account.email||u.email,nome,perfil:u.role,poloId:u.profile?.poloId||'',poloIds:u.profile?.poloIds||[]},role:u.role};
 }
 if(action==='profile-name'){
  if(!['master','secretaria','professor','financeiro','totem'].includes(u.role))fail(403,'Ação não permitida.');
  const name=typeof b.name==='string'?b.name.trim().replace(/\s+/g,' '):'';
  if(name.length<2||name.length>100||/[<>@\x00-\x1f]/.test(name))fail(400,'Informe um nome entre 2 e 100 caracteres.');
  await auth.updateUser(u.uid,{displayName:name});
  if(u.profile)await db.collection('se7Staff').doc(u.uid).update({nome:name});
  return {profile:{uid:u.uid,email:u.email,nome:name,perfil:u.role,poloId:u.profile?.poloId||'',poloIds:u.profile?.poloIds||[]},role:u.role};
 }
 if(u.role==='aluno'){
  const ref=db.collection('students').doc(u.studentId);
  if(action==='change-password'){
   password(b.password);if(!u.student.portalMustChangePassword)fail(400,'A troca obrigatória não está pendente.');if(await authPassword(alias(u.studentId),b.password))fail(400,'Escolha uma senha diferente da temporária.');
   const {lock}=await lockStudent(db,u.studentId);
   try {await auth.updateUser(u.uid,{password:b.password});const v=(u.student.portalSessionVersion||0)+1;await claims(auth,u.uid,{role:'aluno',studentId:u.studentId,portalVersion:v});await auth.revokeRefreshTokens(u.uid);
    await ref.update({portalMustChangePassword:false,portalTemporaryExpiresAt:F.delete(),portalPasswordChangedAt:at(),portalSessionVersion:v});await ref.collection('portalAccessEvents').add({type:'password_changed',tab:null,at:at(),source:'app-aluno'});return {customToken:await auth.createCustomToken(u.uid,{role:'aluno',studentId:u.studentId,portalVersion:v})};
   }finally{await unlock(ref,lock);}
  }
  if(u.student.portalMustChangePassword)fail(403,'Defina uma nova senha para continuar.');
  if(action==='event'){
   if(!['login','resume','tab'].includes(b.type)||b.type==='tab'&&!tabs.includes(b.tab))fail(400,'Evento inválido.');
   if(u.adminActor){await ref.collection('portalAccessEvents').add({type:'admin_'+String(b.type||'').slice(0,20),tab:b.tab||null,at:at(),source:'app-aluno-admin',actorUid:u.adminActor.uid,actorName:u.adminActor.name});return {ok:true};}
   await limits(db,req,'event:'+u.uid);const batch=db.batch();batch.set(ref.collection('portalAccessEvents').doc(),{type:b.type,tab:b.type==='tab'?b.tab:null,at:at(),source:'app-aluno'});const patch={portalLastAccessAt:at()};if(b.type==='login'){patch.portalLastLoginAt=at();patch.portalLoginCount=F.increment(1);}if(b.type==='tab')patch[`portalTabCounts.${b.tab}`]=F.increment(1);batch.update(ref,patch);await batch.commit();return {ok:true};
  }
  if(action==='qr'){
   await limits(db,req,'qr:'+u.uid);
   const token=randomBytes(24).toString('hex');
   return db.runTransaction(async tx=>{
    const doc=await tx.get(ref);const student=doc.data();
    if(!student||student.portalBlocked||student.portalMustChangePassword||student.se7AuthLock||student.se7AuthUid!==u.uid||(student.portalSessionVersion||0)!==(u.portalVersion||0))fail(403,'Acesso alterado. Entre novamente.');
    const serverTime=Date.now(),expiresAt=serverTime+30000;
    tx.set(db.collection('se7AttendanceQr').doc(u.uid),{studentId:u.studentId,authUid:u.uid,portalVersion:student.portalSessionVersion||0,tokenHash:digest(token),issuedAt:new Date(serverTime),expiresAt:new Date(expiresAt),used:false});
    if(Object.hasOwn(student,'qrAttendanceToken')||student.qrAttendanceVersion!==2)tx.update(ref,{qrAttendanceToken:F.delete(),qrAttendanceVersion:2});
    return {token,qr:'SE7:ATTENDANCE:2:'+token,serverTime,expiresAt,ttlSeconds:30};
   });
  }
  if(action==='documents'){
   const result=await submitDocument(db,b,u);let emailJobs=[],emailWarning='';try{emailJobs=(await mail.documentsEmail(db,u.studentId)).jobs;}catch{emailWarning='Documento salvo. O aviso por e-mail precisa ser preparado novamente.';}return {...result,emailJobs,emailWarning};
  }
  if(action==='student-config'){const d=(await db.collection('config').doc('institution').get()).data()||{};return {...await publicInfo(db),gdriveUrl:typeof d.gdriveUrl==='string'?d.gdriveUrl:''};}
  fail(403,'Operação não permitida.');
 }
 if(action==='prepare-student'){
  if(!['master','secretaria'].includes(u.role))fail(403,'Acesso restrito.');
  const d=await db.collection('students').doc(validId(b.id)).get();
  if(!d.exists)fail(404,'Aluno não encontrado.');
  polos.assertStudent(u,d.data());
  const isNew=b.newEnrollment===true&&d.createTime?.toDate().toLocaleDateString('en-CA',{timeZone:'America/Fortaleza'})===enrollmentToday()&&!d.data().enrollmentRegisteredAt;
  if(!isNew){await prepareStudent(db,d);return {ok:true};}
  const c=await db.collection('courses').doc(d.data().courseId).get();
  const contract=await eja.prepareEnrollment(db,c.data(),{ejaPaymentMode:b.ejaChoice?.paymentMode,ejaCashPaymentType:b.ejaChoice?.cashPaymentType,ejaCardInstallments:b.ejaChoice?.cardInstallments,ejaPricingRevision:b.ejaChoice?.pricingRevision});
  if(c.data()?.ejaMode==='prova-unica'&&b.enrollmentSource){
   await db.runTransaction(async tx=>{
    const fresh=await tx.get(d.ref),student=fresh.data();
    if(!student||student.courseId!==c.id||student.enrollmentRegisteredAt)fail(409,'A matrícula foi alterada. Atualize a ficha.');
    polos.assertStudent(u,student);
    if(student.enrollmentSource){
     if(student.enrollmentSource!==b.enrollmentSource||(student.consultantId||'')!==(b.consultantId||''))fail(409,'A origem da matrícula já foi registrada.');
     return;
    }
    const source=await enrollmentReferral(db,tx,b,true);
    tx.update(d.ref,source);
    writeReferral(tx,db,d.id,source,student.fullname,d.createTime.toDate().toISOString(),contract?.cashPaymentType==='PIX'?'pix':contract?.paymentMode);
   });
  }
  await prepareStudent(db,d);
  if(contract)await eja.initialize(db,d.id,d.data(),contract);
  else await enrollmentAsaas.markNew(db,d.id);
  if(d.data().enrollmentDate){await academicIngress.refresh(db,d.id,u);await d.ref.update({enrollmentRegisteredAt:new Date().toISOString()});}
  else await academicIngress.stampNew(db,d.id);
  await authorizeEnrollmentEmail(db,d.id);
  return {ok:true,...(b.enrollmentSource==='consultant'?{consultantEnrollmentId:d.id}:{})};
 }
 if(action==='attendance'){
  if(!['totem','master'].includes(u.role))fail(403,'Acesso restrito ao Totem.');await limits(db,req,'attendance:'+u.uid);
  if(typeof b.qr!=='string'||!/^SE7:ATTENDANCE:2:[a-f0-9]{48}$/.test(b.qr))fail(400,'QR Code antigo ou inválido. Abra novamente a carteirinha no aplicativo atualizado.');
  const tokenHash=digest(b.qr.split(':')[3]);
  const matches=await db.collection('se7AttendanceQr').where('tokenHash','==',tokenHash).limit(2).get();
  if(matches.size!==1)fail(404,'QR Code substituído ou inválido. Aguarde o novo código na carteirinha.');
  const qrRef=matches.docs[0].ref;
  const attendanceResult=await db.runTransaction(async tx=>{
   const qrSnap=await tx.get(qrRef),q=qrSnap.data();const now=new Date();
   if(!q||q.tokenHash!==tokenHash)fail(400,'QR Code substituído. Aguarde o novo código.');
   if(!q.expiresAt||now.getTime()>=q.expiresAt.toMillis())fail(400,'QR Code expirado. Aguarde o novo código na carteirinha.');
   if(q.used)fail(409,'QR Code já utilizado. Aguarde o novo código na carteirinha.');
   const studentRef=db.collection('students').doc(validId(q.studentId));
   const studentSnap=await tx.get(studentRef),student=studentSnap.data();
   if(!student||student.se7AuthUid!==q.authUid||(student.portalSessionVersion||0)!==q.portalVersion||student.portalBlocked||student.portalMustChangePassword||student.se7AuthLock||!['Ativo','Ativa'].includes(student.status)||!student.classId)fail(403,'Aluno sem acesso ativo ou turma. Procure a secretaria.');
   const date=now.toLocaleDateString('en-CA',{timeZone:'America/Fortaleza'});if(student.enrollmentDate&&date<student.enrollmentDate)fail(409,'Presença anterior ao início acadêmico do aluno. Procure a secretaria.');
   const attendanceRef=db.collection('attendance').doc(`presenca_${studentRef.id}_${date}`);
   const existing=await tx.get(attendanceRef);
   const dayEvents=await tx.get(db.collection('academicCalendars').where('classId','==',student.classId));if(dayEvents.docs.some(d=>d.data().eventType==='holiday'&&d.data().dates?.includes(date)))fail(409,'Data registrada como feriado para esta turma. Não será registrada presença de aula.');if(student.enrollmentDate){const entry=planEntry({courseId:student.courseId,classId:student.classId,enrollmentDate:student.enrollmentDate,calendars:dayEvents.docs.map(d=>d.data())});if(!canAttend(student,date,dayEvents.docs.map(d=>d.data())))fail(409,'Aluno ainda não iniciou a primeira disciplina prevista. Procure a secretaria.');}
   tx.update(qrRef,{used:true,usedAt:at(),usedBy:u.uid});
   if(!existing.exists)tx.set(attendanceRef,{studentId:studentRef.id,nomeAluno:student.fullname||'Aluno',data:date,horario:now.toLocaleTimeString('pt-BR',{timeZone:'America/Fortaleza'}),status:'PRESENTE',registradoPor:'Totem QR dinâmico autenticado',actorUid:u.uid,createdAt:at()});
   return {name:student.fullname||'Aluno',repeated:existing.exists,emailStudentId:studentRef.id,emailDate:date,classId:student.classId};
  });let emailJobs=[];try{const subject=await mail.calendarSubject(db,attendanceResult.classId,attendanceResult.emailDate);const job=await mail.queuePresence(db,attendanceResult.emailStudentId,attendanceResult.emailDate,subject,'totem',u.uid);if(job)emailJobs=[job];}catch{console.warn('Presença salva; aviso de e-mail não preparado.');}return {name:attendanceResult.name,repeated:attendanceResult.repeated,emailJobs};
 }
 if(action==='reset-student'){
  if(!['master','secretaria'].includes(u.role))fail(403,'Apenas o master e a secretaria podem gerar senha temporária.');
  const id=validId(b.id),ref=db.collection('students').doc(id);const doc=await ref.get();if(!doc.exists)fail(404,'Aluno não encontrado.');polos.assertStudent(u,doc.data());await prepareStudent(db,doc);
  const {lock}=await lockStudent(db,id);try{const fresh=(await ref.get()).data();const uid=studentUid(id),temporary=randomBytes(9).toString('hex');let user;try{user=await auth.getUser(uid);}catch(e){if(e.code!=='auth/user-not-found')throw e;}
   if(user)await auth.updateUser(uid,{password:temporary});else await auth.createUser({uid,email:alias(id),password:temporary,displayName:fresh.fullname||'Aluno'});
   const v=(fresh.portalSessionVersion||0)+1;await claims(auth,uid,{role:'aluno',studentId:id,portalVersion:v});await auth.revokeRefreshTokens(uid);await ref.update({portalMustChangePassword:true,portalTemporaryExpiresAt:new Date(Date.now()+86400000).toISOString(),portalSessionVersion:v});await db.collection('se7Credentials').doc(id).delete();await audit(db,id,u,'Redefinição de acesso');return {temporary};
  }finally{await unlock(ref,lock);}
 }
 master(u);
 if(action==='health'){return {ok:true,project:partnerSandboxConfig()?.projectId||PROJECT,uid:u.uid};}
 if(action==='migrate-students'){
  const limit=30;let query=db.collection('students').orderBy('__name__').limit(limit);if(b.after)query=query.startAfter(validId(b.after));const snap=await query.get();const results=[];
  for(const d of snap.docs){try{await prepareStudent(db,d);results.push({id:d.id,ok:true});}catch(e){results.push({id:d.id,ok:false,error:e.message});}}
  return {results,next:snap.size===limit?snap.docs.at(-1).id:null};
 }
 if(action==='block-student'){
  const id=validId(b.id),ref=db.collection('students').doc(id);if(typeof b.blocked!=='boolean')fail(400,'Situação inválida.');await ref.update({portalBlocked:b.blocked,portalSessionVersion:F.increment(1)});try{await auth.updateUser(studentUid(id),{disabled:b.blocked});await auth.revokeRefreshTokens(studentUid(id));}catch(e){if(e.code!=='auth/user-not-found')throw e;}await audit(db,id,u,b.blocked?'Acesso bloqueado':'Acesso liberado');return {ok:true};
 }
 if(action==='staff-list'){const snap=await db.collection('se7Staff').get();return {users:snap.docs.map(d=>({id:d.id,...d.data()}))};}
 if(action==='legacy-staff'){const snap=await db.collection('systemUsers').get();return {users:snap.docs.map(d=>({id:d.id,nome:d.data().nome||d.data().name||'',email:d.data().email||'',perfil:d.data().perfil||''}))};}
 if(action==='staff-create'){
  password(b.password);if(!roles.includes(b.role)||typeof b.email!=='string'||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(b.email)||typeof b.name!=='string'||!b.name.trim()||b.name.length>100||/[<>\x00-\x1f]/.test(b.name))fail(400,'Informe nome, e-mail e um perfil permitido.');
  if(b.role==='secretaria')await polos.requirePolo(db,b.poloId);const email=b.email.trim().toLowerCase();let existing;try{existing=await auth.getUserByEmail(email);}catch(e){if(e.code!=='auth/user-not-found')throw e;}
  if(existing)fail(409,'E-mail já cadastrado no Authentication. Use a função de vincular conta existente.');
  const user=await auth.createUser({email,password:b.password,displayName:b.name});await db.collection('se7Staff').doc(user.uid).set({nome:b.name,email,perfil:b.role,disabled:false,...(b.role==='secretaria'?{poloId:b.poloId,poloIds:[b.poloId]}:{})});await claims(auth,user.uid,{role:b.role});return {uid:user.uid};
 }
 if(action==='staff-link'){
  const uid=validId(b.uid);if(uid===process.env.SE7_MASTER_UID)fail(400,'A conta master não pode ser alterada.');if(!roles.includes(b.role))fail(400,'Perfil inválido.');if(b.role==='secretaria')await polos.requirePolo(db,b.poloId);const user=await auth.getUser(uid);if(user.customClaims?.studentId||uid.startsWith('se7s_'))fail(400,'Conta de aluno não pode ser vinculada como funcionário.');await auth.updateUser(uid,{disabled:false});await db.collection('se7Staff').doc(uid).set({nome:user.displayName||user.email||'Funcionário',email:user.email||'',perfil:b.role,disabled:false,...(b.role==='secretaria'?{poloId:b.poloId,poloIds:[b.poloId]}:{})},{merge:true});await claims(auth,uid,{role:b.role});return {ok:true};
 }
 if(action==='staff-disable'){
  const uid=validId(b.uid);if(uid===process.env.SE7_MASTER_UID)fail(400,'Não é permitido desativar o master.');const doc=await db.collection('se7Staff').doc(uid).get();if(!doc.exists)fail(404,'Funcionário não cadastrado.');await db.collection('se7Staff').doc(uid).update({disabled:true});await auth.updateUser(uid,{disabled:true});await auth.revokeRefreshTokens(uid);return {ok:true};
 }
 fail(400,'Operação desconhecida.');
}
const consultantAuditActions={'personal-save':'Atualizou os dados pessoais do consultor EJA','pix-save':'Atualizou a chave Pix do consultor EJA','photo-save':'Atualizou a foto do consultor EJA',request:'Solicitou repasse para o consultor EJA'};
const auditActionNames={'eja-consultant-enroll':'Matriculou aluno por indicação de consultor EJA','renegotiation-begin':'Confirmou renegociação de mensalidades','renegotiation-step':'Processou substituição de cobranças de renegociação','renegotiation-quote':'Consultou condições de renegociação','agreement-reject':'Reprovou proposta de acordo — aluno não aceitou','lesson-realization-save':'Alterou a data de realização de uma aula','census-save':'Salvou acompanhamento do Censo Escolar','audit-clear':'Limpou registros da auditoria','collaborator-save':'Atualizou cadastro do colaborador','collaborator-state':'Alterou situação do colaborador','polo-save':'Salvou cadastro de polo','polo-bind':'Atualizou vínculo de acesso aos polos','polo-student':'Alterou o polo do aluno','exam-scan-review':'Conferiu marcações duvidosas e calculou notas','exam-scan-status':'Consultou confirmação do lançamento de notas','transfer-authorization-request':'Solicitou autorização para emitir guia de transferência','transfer-authorization-decide':'Analisou autorização de transferência','academic-document-issue':'Emitiu documento pela Secretaria Acadêmica','academic-document-revoke':'Revogou documento acadêmico','diploma-draft-save':'Salvou escrituração institucional do diploma','diploma-authorize':'Autorizou emissão do diploma com senha Master','diploma-print-record':'Registrou emissão do diploma','exam-catalog':'Consultou avaliações e dados do professor','exam-get':'Abriu uma avaliação para edição','exam-save':'Salvou avaliação','exam-roster':'Consultou alunos para impressão','exam-print':'Gerou prova nominal e cartão-resposta','exam-scan-start':'Identificou cartão-resposta para correção','exam-scan-preview':'Analisou foto do cartão-resposta','exam-scan-commit':'Registrou correção e notas da avaliação','exam-results':'Consultou correções','exam-result':'Consultou cartão corrigido','exam-point':'Consultou frequência e pagamentos','exam-bind':'Vinculou acesso do professor','exam-verify':'Validou QR de documento'};
export async function dispatch(services,req,b){
 delete req.se7AuditIdentity;delete req.se7PortalAdmin;
 const record=async(result,failed=false)=>{const u=req.se7AuditIdentity;if(failed||b.action==='audit-clear'&&result?.more||!mutationAction(b.action,b)||result?.duplicate||['audit-event','transfer-authorization-list'].includes(b.action)||!u||!['master','secretaria','professor','financeiro','totem','preceptor'].includes(u.role))return;const action=String(b.action||'').slice(0,100),details=[];for(const key of ['id','uid','poloId','teacherId','classId','studentId','examId','planId','paymentId'])if(typeof b[key]==='string'&&/^[A-Za-z0-9_-]{1,150}$/.test(b[key]))details.push(key+': '+b[key]);if(action==='portal-admin'){const a=req.se7PortalAdmin;details.push('Acesso administrativo ao portal', 'Operação: '+(a?.action||b.operation||''));if(a)details.push('Aluno: '+a.studentId);if(b.operation==='open'&&b.studentId)details.push('Aluno: '+b.studentId);if(b.operation==='close'&&result?.studentId)details.push('Aluno: '+result.studentId);for(const k of ['type','id','tab','date','term'])if(typeof b.payload?.[k]==='string'||typeof b.payload?.[k]==='number')details.push(k+': '+String(b.payload[k]).replace(/[\x00-\x1f<>]/g,'').slice(0,120));}if(result?.id&&!b.id)details.push('id: '+String(result.id).slice(0,150));if(action==='eja-consultant-preview')details.push('Consultor: '+b.consultantId);if(action==='eja-consultant-enroll'&&result?.student?.id)details.push('Aluno: '+result.student.id,'Consultor: '+b.consultantId);if(action==='audit-clear')details.push('Registros removidos neste lote: '+result.removed);if(action==='exam-save')details.push(b.state==='final'?'Finalizada':'Rascunho');if(result?.duplicate)details.push('Operação já registrada; sem duplicação');const now=new Date();try{await services.db.collection('systemLogs').add({dataHora:now.toLocaleString('pt-BR',{timeZone:'America/Fortaleza'}),createdAt:now.toISOString(),usuario:u.profile?.nome||u.name||u.email||u.uid,perfil:u.role.toUpperCase(),modulo:action==='portal-admin'?'Portal do Aluno / Acesso administrativo':action.startsWith('academic-document-')?'Secretaria Acadêmica / Documentos':action.startsWith('exam-')?'Gestão de Avaliações':action.startsWith('asaas-')?'Financeiro / Asaas':action.startsWith('email-')?'E-mails':action.startsWith('notices-')?'Avisos':action.startsWith('staff-')?'Acessos':'Sistema / '+action,acao:(failed?'Não concluído: ':'Concluído: ')+((action==='eja-consultant-preview'&&consultantAuditActions[b.operation])||auditActionNames[action]||action)+(details.length?' • '+details.join(' • '):''),actorUid:u.uid,actionKey:action==='portal-admin'?b.callAction:action,origem:'servidor'});}catch{console.warn('SE7: não foi possível gravar o registro de auditoria.');}};
 try{const result=await dispatchOperation(services,req,b);await record(result);
  const action=b.action;
  const identity=req.se7AuditIdentity;
  const event=action==='course-save'&&!b.id ? ['course',result.id,'Novo curso cadastrado · '+result.course.name]
   : action==='exam-save'&&result.readyNotice ? ['exam-ready',result.id,result.readyNotice]
   : action==='eja-consultant-access-request' ? ['consultant',result.requestId]
   : ['signup','eja-consultant-enroll'].includes(action) ? ['missing',result.student?.id]
   : action==='eja-enrollment-save'&&!b.studentId ? ['missing',result.id]
   : ['documents','documents-submit'].includes(action) ? ['document',result.submissionId]
   : action==='attendance-justification-save' ? ['justification',result.justification?.id]
   : action==='eja-schedule'&&result.scheduled ? ['eja',identity?.studentId+':schedule:'+b.date]
   : ['eja-exam-finish','eja-exam-submit-subject'].includes(action)&&result.attempt?.state==='finished' ?
     ['eja',identity?.studentId+':finish:'+result.attempt.finishedAt]
   : null;
  if(action==='eja-consultant-enroll'||action==='signup'&&b.student?.enrollmentSource==='consultant'){
   await publishConsultantEnrollment(services.db,services.auth,result.student?.id);
  }
  if(action==='prepare-student'&&result.consultantEnrollmentId){
   await publishConsultantEnrollment(services.db,services.auth,result.consultantEnrollmentId);
   return {ok:true};
  }
  if(action==='eja-consultant-request'||action==='eja-consultant-preview'&&b.operation==='request'){
   await publishConsultantPayout(services.db,services.auth,result.id);
  }
  if(event)await publishMatrizPush(services.db,services.auth,...event);
  if(action==='eja-consultant-access-request')return {ok:true};
  return result;}catch(error){await record(null,true);throw error;}
}

export default async function handler(req,res){
 let requestedAction='';
 res.setHeader('Cache-Control','no-store');res.setHeader('X-Content-Type-Options','nosniff');
 try {
  const native=scannerCors(req,res);if(req.method==='OPTIONS'&&native){res.status(204).end();return;}if(req.method!=='POST')fail(405,'Use POST.');const origin=req.headers.origin;const sandbox=partnerSandboxConfig();if(sandbox?origin!==sandbox.origin:(!['https://sistema-escolar-ten-mu.vercel.app','https://sistema-escolar-se7-escola.vercel.app','https://sistema-escolar-git-main-se7-escola.vercel.app'].includes(origin)&&!native))fail(403,'Origem não autorizada.');
  if(!String(req.headers['content-type']||'').startsWith('application/json'))fail(415,'Envie JSON.');let b;try{b=typeof req.body==='string'?JSON.parse(req.body):req.body;}catch{fail(400,'JSON inválido.');}if(!b||Array.isArray(b)||typeof b.action!=='string'||JSON.stringify(b).length>(['internship-agreement-file-upload','internship-student-term-file-upload','eja-certificate-upload'].includes(b.action)?2900000:(b.action==='internship-preceptor-document-upload'||b.action==='internship-document-upload'||b.action==='portal-admin'&&b.callAction==='internship-document-upload')?750000:b.action.startsWith('internship-payroll-')?750000:b.action==='materials-save'?2900000:b.action==='collaborator-save'?350000:b.action==='notices-save'||b.action==='exam-scan-preview'||b.action==='payroll-receipt-save'||b.action==='eja-consultant-payout-save'||b.action==='expenses-pay'||b.action==='expenses-receipt-save'||b.action==='attendance-justification-save'?750000:['internship-evaluate','internship-evaluation-draft-save','internship-criteria-save'].includes(b.action)?50000:b.action==='eja-consultant-artwork-save'?860000:b.action==='eja-enrollment-save'?1100000:b.action==='exam-save'?250000:(['profile-save','staff-profile-save','student-avatar-save','eja-consultant-photo-save'].includes(b.action)||(b.action==='eja-consultant-preview'&&b.operation==='photo-save')||(b.action==='portal-admin'&&b.callAction==='student-avatar-save'))?100000:12000))fail(400,'Requisição inválida.');
  requestedAction=b.action==='portal-admin'?String(b.callAction||''):b.action;
  if(!nativeRequestAllowed(req,b))fail(403,'Operação não permitida para o leitor de avaliações.');
  if(!process.env.SE7_MASTER_UID)throw new Error('Master não configurado.');const result=await dispatch(services(),req,b);res.status(200).json(result);
 }catch(e){if(requestedAction.startsWith('renegotiation-')&&(!e.status||e.status===500)){console.error('SE7 renegotiation consultation',{action:requestedAction,code:String(e.code||'internal').slice(0,80),name:String(e.name||'Error').slice(0,60),frames:String(e.stack||'').split('\n').slice(1,6).map(line=>line.trim())});e=consultationFailure(e);}const status=e.status||500;if(status===500)console.error('SE7 API',e.code||'internal');res.status(status).json({error:status===500?'Não foi possível concluir. Verifique a configuração do servidor.':e.message,...(e.safeCode?{code:e.safeCode}:{}),...(e.safeCode==='PORTAL_MAINTENANCE'&&e.maintenance?{maintenance:e.maintenance}:{})});}
}
