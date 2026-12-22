import {trialActive,trialPlan} from './eja-partner-plan-values.mjs';
import {assertPartnerAvailable} from './eja-partner-maintenance.mjs';
import {partnerSandbox as sandbox} from './partner-sandbox.mjs';
import {localDate} from './eja-policy.mjs';
import {createCipheriv,createDecipheriv,randomBytes,hkdfSync,createHash,timingSafeEqual} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const digits=v=>String(v||'').replace(/\D/g,'');
const collection='se7PartnerAsaasPrivate';
function key(){const secret=process.env.SE7_PARTNER_ASAAS_ENCRYPTION_KEY;if(!secret||Buffer.from(secret,'base64').length!==32)fail(503,'Proteção de credenciais ainda não configurada. Contate o suporte SE7.');return Buffer.from(secret,'base64');}
function seal(value,uid){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv);c.setAAD(Buffer.from(uid));const ciphertext=Buffer.concat([c.update(value,'utf8'),c.final()]);return {iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')};}
function unseal(v,uid){const c=createDecipheriv('aes-256-gcm',key(),Buffer.from(v.iv,'base64'));c.setAAD(Buffer.from(uid));c.setAuthTag(Buffer.from(v.tag,'base64'));return Buffer.concat([c.update(Buffer.from(v.ciphertext,'base64')),c.final()]).toString('utf8');}

function assertAsaasEnvironment(db){
 if(sandbox()&&db.projectId==='sistema-escolar-nuvem')fail(503,'Sandbox requer um Firebase de homologação separado.');
}
async function request(token,path,method='GET',body){let response;try{response=await fetch((sandbox()?'https://api-sandbox.asaas.com/v3':'https://api.asaas.com/v3')+path,{method,headers:{access_token:token,'Content-Type':'application/json','User-Agent':'SE7-Gestao-Academica/1.0'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000),redirect:'error'});}catch{fail(503,'Não foi possível consultar o Asaas. Tente novamente.');}if(!response.ok)fail(response.status===401||response.status===403?400:502,'O Asaas não autorizou a consulta. Confira a chave e as permissões.');return response.json();}
export async function integrationAction(db,b,u,access){
 if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
 const uid=u.uid,pr=db.collection('se7EjaPartners').doc(uid),ref=db.collection(collection).doc(uid),p=(await pr.get()).data();if(!p)fail(404,'Parceiro não encontrado.');
 const old=(await ref.get()).data();
 assertAsaasEnvironment(db);
 const environment=sandbox()?'sandbox':'production';
 if(old?.encrypted&&(old.environment||'production')!==environment)fail(409,'Conta vinculada a outro ambiente Asaas.');
 const view=x=>({state:x?.state||'not_connected',approval:x?.approval||null,checkedAt:x?.checkedAt||null,webhookConfigured:!!x?.webhookId,webhookVerified:!!x?.lastEventAt,receivingEnabled:!p.isDemo&&x?.state==='webhook_configured'&&process.env.SE7_PARTNER_BILLING_ENABLED==='true',demonstration:p.isDemo===true});
 if(b.action==='eja-partner-asaas-get')return view(old);
 if(!['active','trial'].includes(access(p)))fail(403,'Licença indisponível.');
 if(p.isDemo){if(b.action==='eja-partner-asaas-simulate'){const state={state:'demo_validated',approval:'SIMULAÇÃO',checkedAt:new Date().toISOString()};await ref.set(state);return view(state);}fail(403,'Não envie credenciais reais no ambiente demonstrativo.');}
 if(!['eja-partner-asaas-connect','eja-partner-asaas-refresh'].includes(b.action))fail(400,'Operação inválida.');
 if(b.action.endsWith('-refresh')&&!old?.encrypted)fail(409,'Conecte uma conta primeiro.');
 key();const token=b.action.endsWith('-refresh')?unseal(old.encrypted,uid):String(b.apiKey||'').trim();
 if(token.length<20||token.length>512||/\s/.test(token)||token===process.env.ASAAS_API_KEY)fail(400,'Informe uma chave de produção própria da instituição.');
 const tax=digits(p.businessProfile?.taxId);if(tax.length!==14)fail(409,'Preencha o CNPJ da instituição antes de conectar.');
 const [info,status]=await Promise.all([request(token,'/myAccount/commercialInfo/'),request(token,'/myAccount/status/')]);
 if(!sandbox()&&process.env.ASAAS_API_KEY){
  const central=await request(process.env.ASAAS_API_KEY,'/myAccount/commercialInfo/');
  if(!digits(central.cpfCnpj)||digits(central.cpfCnpj)===tax)fail(409,'A conta central não pode ser vinculada ao parceiro.');
 }
 if(digits(info.cpfCnpj)!==tax)fail(409,'O CNPJ da conta Asaas não corresponde ao cadastro da instituição.');
 const approval=String(status.general||'UNKNOWN');
 const fingerprint=createHash('sha256').update(token).digest('hex');
 // Reserve the account CNPJ to one partner. A different API key for the same account cannot bypass this index.
 const owner=db.collection('se7PartnerAsaasOwners').doc(tax);
 await db.runTransaction(async tx=>{const [o,current]=await Promise.all([tx.get(owner),tx.get(ref)]);if(o.exists&&o.data().uid!==uid)fail(409,'Conta já vinculada a outro parceiro.');if(current.exists&&current.data().taxId&&current.data().taxId!==tax)fail(409,'Alteração de titularidade requer suporte SE7.');tx.set(owner,{uid});tx.set(ref,{state:'validating',approval,checkedAt:new Date().toISOString(),encrypted:seal(token,uid),taxId:tax,fingerprint,environment},{merge:true});});
 if(approval!=='APPROVED'){await ref.set({state:'pending_approval'},{merge:true});return view((await ref.get()).data());}
 const webhookToken=createHash('sha256').update(Buffer.from(hkdfSync('sha256',key(),Buffer.from(uid),Buffer.from('se7-partner-webhook-v1'),32))).digest('hex');
 const origin=sandbox()?process.env.SE7_PARTNER_ASAAS_SANDBOX_ORIGIN:'https://sistema-escolar-se7-escola.vercel.app';
 if(!origin||!/^https:\/\/[a-z0-9.-]+$/i.test(origin)||sandbox()&&/^https:\/\/sistema-escolar(?:-|\.)/i.test(origin))fail(503,'Endereço de homologação Asaas indisponível.');
 const url=origin+'/api/asaas-webhook?partner='+encodeURIComponent(uid);
 const email=p.businessProfile?.contactEmail||p.email;if(!email||!/^\S+@\S+\.\S+$/.test(email))fail(409,'Informe um e-mail de contato válido.');
 const events=['PAYMENT_CREATED','PAYMENT_UPDATED','PAYMENT_CONFIRMED','PAYMENT_RECEIVED','PAYMENT_OVERDUE','PAYMENT_DELETED','PAYMENT_REFUNDED','PAYMENT_REFUND_IN_PROGRESS','PAYMENT_CHARGEBACK_REQUESTED','PAYMENT_CHARGEBACK_DISPUTE','CHECKOUT_PAID','CHECKOUT_CANCELED','CHECKOUT_EXPIRED'];
 const body={name:'SE7 Gestão Acadêmica',url,email,enabled:true,interrupted:false,sendType:'SEQUENTIALLY',authToken:webhookToken,events};
 let found=[];for(let offset=0;offset<1000;offset+=100){const page=await request(token,'/webhooks?limit=100&offset='+offset);if(!Array.isArray(page.data))fail(502,'Lista de webhooks inválida.');found.push(...page.data.filter(x=>x.url===url));if(!page.hasMore)break;if(offset===900)fail(409,'Confira a lista de webhooks no Asaas.');}
 if(found.length>1)fail(409,'Webhooks duplicados. Contate o suporte.');
 // Reserve a single creation attempt; reconcile by URL on retry rather than blindly issuing another POST.
 const claimed=await db.runTransaction(async tx=>{const snap=await tx.get(ref),d=snap.data();if(d?.fingerprint!==fingerprint)fail(409,'Conexão alterada.');if(found.length)return false;if(d.webhookAttempt)fail(409,'Criação anterior sem confirmação. Confira o webhook no painel Asaas e consulte novamente.');tx.update(ref,{webhookAttempt:true});return true;});
 const hook=found.length?await request(token,'/webhooks/'+encodeURIComponent(found[0].id),'PUT',body):claimed?await request(token,'/webhooks','POST',body):null;
 if(!hook?.id||hook.url!==url||hook.enabled!==true||hook.interrupted===true)fail(502,'Webhook não confirmado. Consulte a situação novamente.');
 await ref.set({state:'webhook_configured',webhookId:hook.id,webhookAttempt:false,checkedAt:new Date().toISOString()},{merge:true});return view((await ref.get()).data());
}

export async function receivePartnerWebhook(db,uid,provided,b){
 assertAsaasEnvironment(db);
 if(typeof uid!=='string'||!/^parceiro_[A-Za-z0-9_-]{1,130}$/.test(uid))fail(400,'Parceiro inválido.');
 const ref=db.collection(collection).doc(uid),d=(await ref.get()).data();
 if(!d?.encrypted||typeof provided!=='string')fail(403,'Webhook não autorizado.');
 const expected=createHash('sha256').update(Buffer.from(hkdfSync('sha256',key(),Buffer.from(uid),Buffer.from('se7-partner-webhook-v1'),32))).digest('hex');
 const a=Buffer.from(provided),z=Buffer.from(expected);if(a.length!==z.length||!timingSafeEqual(a,z))fail(403,'Webhook não autorizado.');
 if(!b||typeof b.id!=='string'||!/^[-_A-Za-z0-9.]{1,200}$/.test(b.id)||typeof b.event!=='string')fail(400,'Evento inválido.');
 // Ignore unrelated payments. Only record notifications; never mark tuition as paid without a registered local charge.
 const event=ref.collection('events').doc(createHash('sha256').update(b.id).digest('hex'));
 await db.runTransaction(async tx=>{const old=await tx.get(event);if(old.exists)return;const paymentId=typeof b.payment?.id==='string'?b.payment.id.slice(0,160):'';tx.create(event,{event:b.event.slice(0,100),paymentId,receivedAt:new Date().toISOString(),state:'received_unreconciled'});tx.update(ref,{lastEventAt:new Date().toISOString()});});
 const reconciled=await reconcilePartnerEvent(db,uid,b.payment?.id,b.payment?.externalReference,b.payment?.checkoutSession||b.checkout?.id,b.event);if(reconciled)await event.set({state:'reconciled'},{merge:true});
 return true;
}

const safeId=v=>{if(typeof v!=='string'||!/^[-_A-Za-z0-9]{1,160}$/.test(v))fail(400,'Identificador inválido.');return v;};
const ledger=(db,uid)=>db.collection(collection).doc(safeId(uid)).collection('charges');
const customerLedger=(db,uid)=>db.collection(collection).doc(safeId(uid)).collection('customers');
const amount=v=>{if(!Number.isSafeInteger(v)||v<1||v>10000000)fail(400,'Valor inválido.');return v;};
const paymentCents=p=>Math.round(Number(p.originalValue??p.value)*100);
const safeURL=v=>{try{const u=new URL(v);return u.protocol==='https:'&&(u.hostname==='asaas.com'||u.hostname.endsWith('.asaas.com'))?u.href:'';}catch{return '';}};
const paid=p=>!p.deleted&&!p.refunded&&!p.chargeback&&['RECEIVED','CONFIRMED','RECEIVED_IN_CASH'].includes(p.status)&&!(p.refunds||[]).some(r=>r.status==='DONE');
export function partnerPaymentSchedule(pricing,mode,months,choice,firstDate){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(firstDate)||new Date(firstDate+'T12:00:00Z').toISOString().slice(0,10)!==firstDate)fail(400,'Vencimento inválido.');
 let count=1,cents;
 const hostedCard=choice==='card'&&Number.isSafeInteger((mode==='prova-unica'?pricing?.single:pricing?.modular?.[months])?.cardCents);
 if(mode==='prova-unica'){const p=pricing?.single;if(!p?.enabled)fail(409,'Prova Única indisponível.');if(choice==='cash')cents=p.cashCents;else if(choice==='card')cents=p.cardCents??(p.installmentsEnabled?p.installmentCents*p.installments:p.cashCents);else if(choice==='installments'&&p.installmentsEnabled){count=p.installments;cents=p.installmentCents;}else fail(400,'Condição indisponível.');}
 else if(mode==='modular'){if(![3,6,9].includes(months))fail(400,'Duração inválida.');const p=pricing?.modular?.[months];if(!p?.enabled)fail(409,'Duração indisponível.');if(choice==='cash'&&p.cashEnabled)cents=p.cashCents;else if(choice==='card')cents=p.cardCents??p.monthlyCents*months;else if(choice==='installments'){count=months;cents=p.monthlyCents;}else fail(400,'Condição indisponível.');}
 else fail(400,'Modalidade inválida.');
 amount(cents);if(!Number.isInteger(count)||count<1||count>12)fail(400,'Quantidade de parcelas inválida.');
 const [year,month,day]=firstDate.split('-').map(Number);
 return Array.from({length:count},(_,i)=>{const start=new Date(Date.UTC(year,month-1+i,1,12)),last=new Date(Date.UTC(start.getUTCFullYear(),start.getUTCMonth()+1,0,12)).getUTCDate();start.setUTCDate(Math.min(day,last));return {term:i+1,amountCents:cents,dueDate:start.toISOString().slice(0,10),...(hostedCard?{hostedCard}: {})};});
}
async function ownAccount(db,uid,{emit=false}={}){
 assertAsaasEnvironment(db);
 const [p,d]=await Promise.all([db.collection('se7EjaPartners').doc(uid).get(),db.collection(collection).doc(uid).get()]);const profile=p.data(),account=d.data();
 if(!profile||profile.isDemo||!account?.encrypted||!account.webhookId||account.approval!=='APPROVED'||account.state!=='webhook_configured')fail(409,'Conta individual não validada.');
 if((account.environment||'production')!==(sandbox()?'sandbox':'production'))fail(409,'Conta vinculada a outro ambiente Asaas.');
 if(emit&&(profile.active!==true||profile.state!=='active'||!(Date.parse(profile.licenseEndsAt)>Date.now())))fail(403,'Licença indisponível.');
 if(emit&&process.env.SE7_PARTNER_BILLING_ENABLED!=='true')fail(503,'Emissão individual aguardando homologação.');
 const token=unseal(account.encrypted,uid);if(token===process.env.ASAAS_API_KEY)fail(403,'Conta central não autorizada para parceiros.');
 const info=await request(token,'/myAccount/commercialInfo/');if(digits(info.cpfCnpj)!==account.taxId||account.taxId!==digits(profile.businessProfile?.taxId))fail(409,'Titularidade divergente.');
 return {token,profile,account};
}
export function reservePartnerReschedule(tx,db,uid,sid,term,fee){
 const id=safeId(sid)+'_'+safeId(term);
 tx.create(ledger(db,uid).doc(id),{
  partnerId:uid,studentId:sid,term,kind:'reschedule',amountCents:fee.amountCents,
  dueDate:fee.dueDate,state:'reserved',externalReference:'se7-partner:'+uid+':'+id,createdAt:fee.requestedAt
 });
}
export async function reservePartnerCharges(tx,db,uid,sid,schedule){
 safeId(uid);safeId(sid);if(!Array.isArray(schedule)||!schedule.length||schedule.length>12)fail(400,'Plano inválido.');
 for(const row of schedule){amount(row.amountCents);const id=sid+'_'+row.term;tx.create(ledger(db,uid).doc(id),{partnerId:uid,studentId:sid,term:row.term,amountCents:row.amountCents,dueDate:row.dueDate,...(row.hostedCard?{hostedCard:true}:{}),state:'reserved',externalReference:'se7-partner:'+uid+':'+id,createdAt:new Date().toISOString()});}
}
async function partnerCustomer(db,uid,sid,student,token){
 const ref=customerLedger(db,uid).doc(sid),cpf=digits(student.cpf);if(cpf.length!==11)fail(400,'CPF inválido.');
 const old=(await ref.get()).data();if(old?.customerId){const c=await request(token,'/customers/'+safeId(old.customerId));if(c.deleted||digits(c.cpfCnpj)!==cpf)fail(409,'Cliente divergente.');return c.id;}
 const found=await request(token,'/customers?cpfCnpj='+cpf+'&limit=2');const matches=(found.data||[]).filter(c=>!c.deleted&&digits(c.cpfCnpj)===cpf);if(found.hasMore||matches.length>1)fail(409,'CPF duplicado no Asaas do parceiro.');
 if(matches.length===1){await ref.set({customerId:safeId(matches[0].id)});return matches[0].id;}
 await db.runTransaction(async tx=>{const d=await tx.get(ref);if(d.exists)fail(409,'Cliente em processamento ou sem confirmação. Consulte antes de repetir.');tx.create(ref,{state:'sending'});});
 const c=await request(token,'/customers','POST',{name:student.fullname,cpfCnpj:cpf,externalReference:'se7-partner:'+uid+':'+sid,notificationDisabled:true});
 if(digits(c.cpfCnpj)!==cpf)fail(409,'Cliente não confirmado.');await ref.set({customerId:safeId(c.id)});return c.id;
}
async function reconcileCharge(db,uid,ref,p,syncStarted){
 const row=(await ref.get()).data();if(!row||row.partnerId!==uid||p.externalReference!==row.externalReference||p.customer!==row.customerId||paymentCents(p)!==row.amountCents||p.dueDate!==row.dueDate||row.billingType==='CREDIT_CARD'&&p.billingType!=='CREDIT_CARD')fail(409,'Cobrança divergente. Nenhuma baixa efetuada.');
 const id=safeId(p.id),reverse=db.collection(collection).doc(uid).collection('payments').doc(id);
 return db.runTransaction(async tx=>{const [live,link]=await Promise.all([tx.get(ref),tx.get(reverse)]);const d=live.data();if(!d||d.partnerId!==uid||d.amountCents!==paymentCents(p)||d.dueDate!==p.dueDate||d.customerId!==p.customer||d.externalReference!==p.externalReference||p.checkoutId&&d.checkoutId!==p.checkoutId||d.paymentId&&d.paymentId!==id||link.exists&&link.data().chargeId!==ref.id)fail(409,'Vínculo divergente.');
 if((d.syncStarted||0)>syncStarted)return publicCharge(d);
 const studentRef=db.collection('students').doc(safeId(d.studentId));const student=(await tx.get(studentRef)).data();if(!student||student.partnerId!==uid)fail(409,'Matrícula divergente.');
 const course=(await tx.get(db.collection('courses').doc(safeId(student.courseId)))).data();
 const feeRef=d.kind==='reschedule'?db.collection('se7EjaReschedules').doc(d.studentId):null;
 const fee=feeRef?(await tx.get(feeRef)).data()?.fees?.[d.term]:null;
 if(feeRef&&(!fee||fee.partnerId!==uid||fee.amountCents!==d.amountCents))fail(409,'Taxa de reagendamento divergente.');
 const next={paymentId:id,state:p.deleted?'cancelled':paid(p)?'paid':p.status==='OVERDUE'?'overdue':p.refunded||p.status==='REFUNDED'?'refunded':p.chargeback||String(p.status).startsWith('CHARGEBACK')?'disputed':'pending',asaasStatus:String(p.status||''),invoiceUrl:safeURL(p.invoiceUrl),bankSlipUrl:safeURL(p.bankSlipUrl),paymentDate:paid(p)?String(p.clientPaymentDate||p.paymentDate||''):'',syncStarted};const paymentDate=next.paymentDate,validDate=/^\d{4}-\d{2}-\d{2}$/.test(paymentDate)&&!Number.isNaN(Date.parse(paymentDate+'T12:00:00Z'))&&new Date(paymentDate+'T12:00:00Z').toISOString().slice(0,10)===paymentDate;
 if(feeRef)tx.update(feeRef,{['fees.'+d.term+'.state']:next.state==='paid'&&validDate?'confirmed':'pending',['fees.'+d.term+'.dueDate']:d.dueDate});
 if(d.term===1&&course?.nivel==='Supletivo'&&['prova-unica','modular'].includes(course.ejaMode)){
 const confirmed=next.state==='paid'&&validDate;const previous=student.partnerFinance||{};const patch={partnerFinance:{...previous,paymentState:confirmed?'confirmed':'pending',firstPaymentId:id,firstPaymentConfirmedDate:confirmed?(previous.firstPaymentConfirmedDate||paymentDate):previous.firstPaymentConfirmedDate||null}};
 if(course.ejaMode==='prova-unica')patch.controleEJA={...(student.controleEJA||{}),apostilaAtiva:confirmed};
 if(course.ejaMode==='modular'&&course.ejaStage==='medio'&&[3,6,9].includes(student.ejaDurationMonths)){const old=student.ejaModularActivation;patch.ejaModularActivation={confirmed,source:'asaas-partner-confirmed',partnerId:uid,paymentId:id,months:student.ejaDurationMonths,firstPaymentConfirmedDate:old?.source==='asaas-partner-confirmed'&&old.partnerId===uid&&old.paymentId===id&&old.firstPaymentConfirmedDate?old.firstPaymentConfirmedDate:confirmed?paymentDate:null};}
 tx.update(studentRef,patch);}
 tx.set(reverse,{chargeId:ref.id,studentId:d.studentId});tx.update(ref,next);return publicCharge({...d,...next});});
}
function permittedBillingTypes(student,row){
 if(row.kind==='reschedule')return ['BOLETO'];
 if(student.partnerFinance?.choice==='card')return ['CREDIT_CARD'];
 return ['PIX','BOLETO'];
}
function publicCharge(d){return {id:d.studentId+'_'+d.term,term:d.term,amountCents:d.amountCents,dueDate:d.dueDate,state:d.state,paymentDate:d.paymentDate||'',invoiceUrl:d.invoiceUrl||'',bankSlipUrl:d.bankSlipUrl||''};}
export async function partnerChargeAction(db,b,u){
 if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
 if(!['eja-partner-charges-list','eja-partner-charges-emit','eja-partner-charges-sync'].includes(b.action))fail(400,'Operação inválida.');
 const uid=safeId(u.uid),sid=safeId(b.studentId);const st=(await db.collection('students').doc(sid).get()).data();if(!st||st.partnerId!==uid)fail(404,'Matrícula não encontrada.');
 if(b.action==='eja-partner-charges-list'){const rows=await ledger(db,uid).where('studentId','==',sid).limit(20).get();return {rows:rows.docs.map(d=>publicCharge(d.data())).sort((a,b)=>a.term-b.term)};}
 const ref=ledger(db,uid).doc(safeId(b.chargeId)),row=(await ref.get()).data();if(!row||row.studentId!==sid||row.partnerId!==uid)fail(404,'Cobrança não encontrada.');
 return processCharge(db,uid,sid,st,ref,row,{
  emit:b.action==='eja-partner-charges-emit',billingType:b.billingType
 });
}
async function processCharge(db,uid,sid,st,ref,row,{emit,billingType,authUid}){
 const {token}=await ownAccount(db,uid,{emit:emit&&!row.paymentId&&row.state==='reserved'}),syncStarted=Date.now();
 if(row.checkoutId)return syncCardCheckout(db,uid,ref,row,token,syncStarted);
 if(row.paymentId)return reconcileCharge(db,uid,ref,await request(token,'/payments/'+safeId(row.paymentId)),syncStarted);
 if(!row.hostedCard){
 const existing=await request(token,'/payments?externalReference='+encodeURIComponent(row.externalReference)+'&limit=2');const matches=(existing.data||[]).filter(x=>x.externalReference===row.externalReference);if(existing.hasMore||matches.length>1)fail(409,'Cobranças duplicadas. Confira no Asaas.');
 if(matches.length===1)return reconcileCharge(db,uid,ref,matches[0],syncStarted);
 }
 if(!emit||row.state!=='reserved')fail(409,'Emissão não confirmada. Não repita a cobrança.');
 if(!permittedBillingTypes(st,row).includes(billingType))fail(400,'Escolha um meio de pagamento disponível para esta condição.');
 const customerId=await partnerCustomer(db,uid,sid,st,token);
 const dueDate=await db.runTransaction(async tx=>{
  const [charge,currentStudent]=await Promise.all([tx.get(ref),tx.get(db.collection('students').doc(sid))]);
  const live=charge.data(),student=currentStudent.data();
  if(live?.state!=='reserved'||live.partnerId!==uid||live.studentId!==sid)fail(409,'Emissão já iniciada.');
  if(student?.partnerId!==uid||student.portalBlocked||!['Ativo','Ativa'].includes(student.status))fail(403,'Matrícula indisponível.');
  if(authUid&&(student.se7AuthUid!==authUid||student.portalMustChangePassword||student.se7AuthLock))fail(403,'Acesso alterado. Entre novamente.');
  if(!permittedBillingTypes(student,live).includes(billingType))fail(409,'A condição de pagamento mudou. Atualize o Financeiro.');
  if(live.kind==='reschedule'&&student.partnerFinance?.paymentState!=='confirmed')fail(403,'Aguarde a confirmação do primeiro pagamento.');
  const today=localDate(new Date());
  const date=live.dueDate<today?today:live.dueDate;
  tx.update(ref,{state:'sending',customerId,billingType,dueDate:date});
  return date;
 });
 if(row.hostedCard)return createCardCheckout(db,uid,ref,row,token,customerId,dueDate);
 const payment=await request(token,'/payments','POST',{customer:customerId,billingType,value:row.amountCents/100,dueDate,description:row.kind==='reschedule'?'EJA — taxa de reagendamento da prova':billingType==='CREDIT_CARD'?'EJA — pagamento no cartão':'EJA — parcela '+row.term,externalReference:row.externalReference});
 return reconcileCharge(db,uid,ref,payment,syncStarted);
}
async function createCardCheckout(db,uid,ref,row,token,customerId,dueDate){
 const returnUrl='https://sistema-escolar-ten-mu.vercel.app/app-aluno.html';
 const maxInstallmentCount=12;
 const checkout=await request(token,'/checkouts','POST',{
  customer:customerId,externalReference:row.externalReference,
  billingTypes:['CREDIT_CARD'],chargeTypes:['DETACHED','INSTALLMENT'],
  installment:{maxInstallmentCount},minutesToExpire:1440,
  items:[{name:'EJA — pagamento no cartão',quantity:1,value:row.amountCents/100}],
  callback:{successUrl:returnUrl,cancelUrl:returnUrl,expiredUrl:returnUrl}
 });
 const checkoutId=safeId(checkout.id);
 const invoiceUrl='https://'+(sandbox()?'sandbox.asaas.com':'asaas.com')+'/checkoutSession/show?id='+encodeURIComponent(checkoutId);
 const link=db.collection(collection).doc(uid).collection('checkouts').doc(checkoutId);
 const next={checkoutId,invoiceUrl,state:'pending'};
 await db.runTransaction(async tx=>{
  const [charge,mapping]=await Promise.all([tx.get(ref),tx.get(link)]);
  const current=charge.data();
  if(mapping.exists||current?.state!=='sending'||current.customerId!==customerId||current.amountCents!==row.amountCents)fail(409,'Checkout divergente.');
  tx.create(link,{chargeId:ref.id});
  tx.update(ref,next);
 });
 return publicCharge({...row,...next,dueDate});
}
async function syncCardCheckout(db,uid,ref,row,token,syncStarted,closed=false){
 const results=await request(token,'/payments?checkoutSession='+encodeURIComponent(row.checkoutId)+'&limit=100');
 const payments=results.data;
 if(!Array.isArray(payments)||results.hasMore||payments.some(p=>p.customer!==row.customerId||p.billingType!=='CREDIT_CARD'||p.checkoutSession&&p.checkoutSession!==row.checkoutId)||new Set(payments.map(p=>p.id)).size!==payments.length)fail(409,'Pagamentos do cartão divergentes.');
 if(!payments.length){
  if(closed)await db.runTransaction(async tx=>{
   const current=(await tx.get(ref)).data();
   if(current?.checkoutId===row.checkoutId&&!current.paymentId)tx.update(ref,{checkoutId:null,invoiceUrl:'',state:'reserved',syncStarted});
  });
  return publicCharge((await ref.get()).data());
 }
 if(payments.length>1&&(!payments[0].installment||payments.some(p=>p.installment!==payments[0].installment)))fail(409,'Parcelamento do cartão divergente.');
 const total=payments.reduce((sum,p)=>sum+paymentCents(p),0);
 if(total<row.amountCents&&!row.paymentId)return publicCharge(row);
 if(total!==row.amountCents)fail(409,'Valor do cartão divergente.');
 const dates=payments.map(p=>p.clientPaymentDate||p.paymentDate||'').filter(Boolean).sort();
 const refunded=payments.some(p=>p.refunded||['REFUNDED','REFUND_IN_PROGRESS'].includes(p.status)||(p.refunds||[]).some(r=>r.status==='DONE'));
 const chargeback=payments.some(p=>p.chargeback||String(p.status).startsWith('CHARGEBACK'));
 return reconcileCharge(db,uid,ref,{
  id:row.checkoutId,checkoutId:row.checkoutId,customer:row.customerId,externalReference:row.externalReference,
  billingType:'CREDIT_CARD',value:total/100,dueDate:row.dueDate,
  invoiceUrl:row.invoiceUrl,paymentDate:dates[0]||'',refunded,chargeback,
  status:payments.every(paid)&&dates.length===payments.length?'CONFIRMED':'PENDING'
 },syncStarted);
}
async function reconcilePartnerEvent(db,uid,paymentId,externalReference,checkoutId,event){
 if(typeof checkoutId==='string'&&/^[-_A-Za-z0-9]{1,160}$/.test(checkoutId)){
  const mapping=(await db.collection(collection).doc(uid).collection('checkouts').doc(checkoutId).get()).data();
  if(mapping?.chargeId){
   const ref=ledger(db,uid).doc(safeId(mapping.chargeId));
   const row=(await ref.get()).data();
   if(row?.partnerId!==uid||row.checkoutId!==checkoutId)return false;
   const {token}=await ownAccount(db,uid);
   await syncCardCheckout(db,uid,ref,row,token,Date.now(),['CHECKOUT_CANCELED','CHECKOUT_EXPIRED'].includes(event));
   return true;
  }
 }

 if(!paymentId||!/^[-_A-Za-z0-9]{1,160}$/.test(paymentId))return false;
 const link=(await db.collection(collection).doc(uid).collection('payments').doc(paymentId).get()).data();
 const prefix='se7-partner:'+uid+':';
 const chargeId=link?.chargeId||(typeof externalReference==='string'&&externalReference.startsWith(prefix)?externalReference.slice(prefix.length):'');
 if(!/^[-_A-Za-z0-9]{1,160}$/.test(chargeId))return false;
 const ref=ledger(db,uid).doc(chargeId);
 const row=(await ref.get()).data();
 if(!row||row.partnerId!==uid||!row.customerId||!link&&row.externalReference!==externalReference)return false;
 const {token}=await ownAccount(db,uid);const syncStarted=Date.now();if(row.checkoutId){await syncCardCheckout(db,uid,ref,row,token,syncStarted);return true;}const p=await request(token,'/payments/'+paymentId);
 await reconcileCharge(db,uid,ref,p,syncStarted);return true;
}

export async function partnerEnrollmentOffer(db,uid,{demo=false}={}){
 safeId(uid);if(!uid.startsWith('parceiro_'))fail(404,'Link de matrícula inválido.');
 await assertPartnerAvailable(db,uid);
 const [p,c]=await Promise.all([db.collection('se7EjaPartners').doc(uid).get(),db.collection(collection).doc(uid).get()]);
 const partner=p.data(),account=c.data();
 if(demo&&trialActive(partner)){
  const complete=await trialPlan(db);
  const pricing=partner.studentPricing||{single:{enabled:true,cashCents:120000,cardCents:140000,installmentsEnabled:true,installments:2,installmentCents:65000},modular:Object.fromEntries([3,6,9].map(n=>[n,{enabled:true,monthlyCents:20000}]))};
  return {id:uid,name:partner.businessProfile?.tradeName||partner.businessProfile?.companyName||partner.name,mode:complete.mode,pricing,demonstration:true,available:(partner.demoCount||0)<complete.studentLimit,receivingEnabled:false};
 }
 if(!partner||partner.active!==true||partner.state!=='active'||(partner.licenseEndsAt&&Date.parse(partner.licenseEndsAt)<=Date.now()))fail(409,'Instituição indisponível.');
 if(partner.isDemo!==true&&demo)fail(403,'Demonstração indisponível.');
 if(partner.isDemo===true&&!demo)fail(403,'Utilize o link demonstrativo.');
 const pricing=partner.studentPricing||{};
 return {id:uid,name:partner.businessProfile?.tradeName||partner.businessProfile?.companyName||partner.name,mode:partner.mode||'both',pricing,demonstration:partner.isDemo===true,available:partner.isDemo===true||Number(partner.studentLimit)>Number(partner.usedSlots),receivingEnabled:!partner.isDemo&&account?.state==='webhook_configured'&&account?.approval==='APPROVED'&&!!account.webhookId&&process.env.SE7_PARTNER_BILLING_ENABLED==='true'};
}
export async function preparePartnerEnrollment(db,uid,course,data){
 const offer=await partnerEnrollmentOffer(db,uid);if(!offer.receivingEnabled)fail(409,'Recebimento da instituição ainda indisponível.');
 if(!offer.available)fail(409,'Franquia de matrículas esgotada.');
 if(course.nivel!=='Supletivo'||!['prova-unica','modular'].includes(course.ejaMode)||offer.mode!=='both'&&offer.mode!==course.ejaMode)fail(403,'Modalidade não contratada.');
 const firstDate=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
 const schedule=partnerPaymentSchedule(offer.pricing,course.ejaMode,data.ejaDurationMonths,data.partnerPaymentChoice,firstDate);
 const quote=schedule.map(x=>x.amountCents).join(',');if(data.partnerQuote!==quote)fail(409,'Os valores foram atualizados. Reabra a ficha e confira as condições.');
 return {schedule,quote,choice:data.partnerPaymentChoice,billingType:null,firstDate};
}

async function partnerStudent(db,u){
 if(u.role!=='aluno'||!u.studentId)fail(403,'Acesso exclusivo do aluno autenticado.');
 const sid=safeId(u.studentId);
 const student=(await db.collection('students').doc(sid).get()).data();
 if(!student||student.se7AuthUid!==u.uid||student.portalMustChangePassword||student.portalBlocked||
    student.se7AuthLock||(student.portalSessionVersion||0)!==(u.portalVersion||0)||!student.partnerId)
  fail(403,'Matrícula de parceiro não autorizada.');
 return {sid,student,uid:safeId(student.partnerId)};
}
export async function partnerStudentInvoices(db,u){
 const {sid,uid,student}=await partnerStudent(db,u);
 const charges=ledger(db,uid);
 const docs=await db.getAll(...Array.from({length:12},(_,i)=>charges.doc(sid+'_'+(i+1))));
 const condition=student.partnerFinance?.choice;
 const labels={PIX:'Pix',BOLETO:'Boleto',CREDIT_CARD:'Cartão'};
 const states={paid:'PAGO',overdue:'VENCIDO',cancelled:'CANCELADO',refunded:'ESTORNADO',disputed:'CONTESTADO',pending:'PENDENTE',reserved:'PENDENTE',sending:'PENDENTE'};
 return {rows:docs.filter(d=>d.exists).map(d=>d.data())
  .filter(d=>d.studentId===sid&&d.partnerId===uid&&Number.isInteger(d.term)&&Number.isSafeInteger(d.amountCents)&&d.amountCents>0)
  .sort((a,b)=>a.term-b.term).map(d=>({
   id:'partner_'+sid+'_'+d.term,term:d.term,studentId:sid,description:condition==='card'?'EJA — Cartão':condition==='cash'?'EJA — À vista':'EJA — Parcelado · parcela '+d.term,
   amount:d.amountCents/100,date:d.dueDate,status:states[d.state]||'EM ANÁLISE',
   dataPagamento:d.state==='paid'?d.paymentDate||'':'',
   formaPagamento:labels[d.billingType]||'',
   billingOptions:permittedBillingTypes(student,d),
   invoiceUrl:['pending','overdue'].includes(d.state)?safeURL(d.invoiceUrl||d.bankSlipUrl):'',
   canEmit:d.state==='reserved'&&process.env.SE7_PARTNER_BILLING_ENABLED==='true'&&['Ativo','Ativa'].includes(student.status),
   canSync:!!(d.paymentId||d.checkoutId)||d.state==='sending',partnerManaged:true
  }))};
}
export async function partnerStudentCharge(db,u,term,emit,requestedBillingType){
 const {sid,uid,student}=await partnerStudent(db,u);
 if(!(Number.isInteger(term)&&term>=1&&term<=12)&&!(typeof term==='string'&&/^r[1-9]\d{0,3}$/.test(term)))fail(400,'Parcela inválida.');
 const ref=ledger(db,uid).doc(sid+'_'+term);
 const row=(await ref.get()).data();
 if(!row||row.studentId!==sid||row.partnerId!==uid||row.term!==term)fail(404,'Cobrança não encontrada.');
 const billingType=row.kind==='reschedule'?'BOLETO':requestedBillingType??(student.partnerFinance?.choice==='card'?'CREDIT_CARD':student.partnerFinance?.billingType);
 return processCharge(db,uid,sid,student,ref,row,{emit,billingType,authUid:u.uid});
}
export async function partnerReschedulePaymentUrl(db,uid,sid,term){
 const row=(await ledger(db,uid).doc(safeId(sid)+'_'+safeId(term)).get()).data();
 if(row?.partnerId!==uid||row.studentId!==sid||row.kind!=='reschedule'||!['pending','overdue'].includes(row.state))return '';
 return safeURL(row.invoiceUrl||row.bankSlipUrl);
}
