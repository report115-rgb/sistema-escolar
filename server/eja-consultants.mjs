import {receiptFile} from './payroll-receipt.mjs';
import {localDate} from './eja-policy.mjs';
import {validateProfile} from './user-profile.mjs';
import {consultantArtworkAction} from './eja-consultant-artwork.mjs';
import {createHash,randomUUID} from 'node:crypto';
import {validId,password,validCPF} from './security.mjs';
import {api as asaasApi,cents,paymentSummary} from './asaas.mjs';

const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
const profiles='se7EjaConsultants', referrals='se7EjaReferrals', requests='se7EjaCommissionRequests';
const labels={cash:'À vista',pix:'Pix',boleto:'Boleto',card:'Cartão',PIX:'Pix',BOLETO:'Boleto',CREDIT_CARD:'Cartão'};
const clean=(value,max)=>typeof value==='string'?value.trim().slice(0,max):'';

const payoutNoticeDateTime = new Intl.DateTimeFormat('pt-BR', {
 timeZone: 'America/Fortaleza', dateStyle: 'short', timeStyle: 'short'
});
const payoutNoticeMoney = new Intl.NumberFormat('pt-BR', {style: 'currency', currency: 'BRL'});

function payoutWhatsAppNumber(phone) {
 const stored = typeof phone === 'string' ? phone.trim() : '';
 if (!stored || !/^\+?[\d\s().-]+$/.test(stored)) return '';
 const digits = stored.replace(/\D/g, '');
 if (stored.startsWith('+') && !digits.startsWith('55')) return /^[1-9]\d{7,14}$/.test(digits) ? digits : '';
 const national = digits.length >= 12 && digits.startsWith('55') ? digits.slice(2) : digits;
 return /^[1-9]\d[2-9]\d{7,8}$/.test(national) ? '55' + national : '';
}

async function payoutWhatsAppNotice(db, id) {
 const request = (await db.collection(requests).doc(validId(id)).get()).data();
 if (!request) fail(404, 'Solicitação não encontrada.');
 if (request.state !== 'paid') fail(409, 'O aviso fica disponível após o registro do pagamento.');
 const profile = request.consultantId ? (await db.collection(profiles).doc(request.consultantId).get()).data() : null;
 const name = clean(profile?.name, 120) || clean(request.consultantName, 120);
 const date = request.paymentDate || (request.paidAt && Number.isFinite(Date.parse(request.paidAt))
  ? localDate(new Date(request.paidAt)) : '');
 const paidOn = /^\d{4}-\d{2}-\d{2}$/.test(date) ? date.split('-').reverse().join('/') : '';
 const message = [
  '*Mensagem automática — SE7 Gestão Acadêmica*',
  'Aviso de pagamento • ' + payoutNoticeDateTime.format(new Date()),
  '',
  name ? 'Olá, ' + name + '!' : 'Olá!',
  'Seu repasse de comissões no valor de ' + payoutNoticeMoney.format(request.cents / 100) +
   ' foi pago' + (paidOn ? ' em ' + paidOn : '') + '.',
  request.hasReceipt === true
   ? 'O comprovante já está disponível no seu ambiente de consultor, no histórico de repasses.'
   : 'Você pode consultar o pagamento no histórico de repasses do seu ambiente de consultor.',
  '',
  'Equipe Financeira SE7'
 ].join('\n');
 return {number: payoutWhatsAppNumber(profile?.phone), message};
}


function consultantPersonalData(b){
  const cpf=typeof b.cpf==='string'?b.cpf.replace(/\D/g,''):'';
  if(!validCPF(cpf))fail(400,'Informe um CPF válido.');
  const birthDate=typeof b.birthDate==='string'?b.birthDate:'';
  const parsed=new Date(birthDate+'T00:00:00Z');
  if(!/^\d{4}-\d{2}-\d{2}$/.test(birthDate)||!Number.isFinite(+parsed)||
     parsed.toISOString().slice(0,10)!==birthDate||birthDate<'1900-01-01'||birthDate>new Date().toISOString().slice(0,10)){
   fail(400,'Informe uma data de nascimento válida.');
  }
  const details=b.address;
  const cep=typeof details?.cep==='string'?details.cep.replace(/\D/g,''):'';
  const street=clean(details?.street,120),number=clean(details?.number,20),district=clean(details?.district,80);
  const city=clean(details?.city,80),state=clean(details?.state,2).toUpperCase();
  if(!/^\d{8}$/.test(cep)||!street||!number||!city||
     !/^(AC|AL|AP|AM|BA|CE|DF|ES|GO|MA|MT|MS|MG|PA|PB|PR|PE|PI|RJ|RN|RS|RO|RR|SC|SP|SE|TO)$/.test(state)||
     [street,number,district,city].some(value=>/[\x00-\x1f]/.test(value))){
   fail(400,'Informe CEP, rua, número, cidade e UF válidos.');
  }
  const address=[street+', '+number,district,city+'/'+state,'CEP '+cep.slice(0,5)+'-'+cep.slice(5)].filter(Boolean).join(' · ');
  return {cpf,birthDate,address,addressDetails:{cep,street,number,district,city,state}};
}

export const linkedConsultantUid = uid => 'consultor_staff_'+createHash('sha256').update(uid).digest('hex');

export function isConsultantEmployee(user) {
 return ['master','secretaria','professor','financeiro','preceptor'].includes(user.role);
}

export async function approvedLinkedConsultant(db,user) {
 if(!isConsultantEmployee(user))return null;
 const uid=linkedConsultantUid(user.uid);
 const profile=(await db.collection(profiles).doc(uid).get()).data();
 return profile?.active===true&&profile.accessState==='approved'&&profile.linkedStaffUid===user.uid ? uid : null;
}

function requestLinkedConsultant(db,employee,data) {
  const linkedUid=linkedConsultantUid(employee.uid);
  const linkedRef=db.collection(profiles).doc(linkedUid);
  return db.runTransaction(async tx=>{
   const existing=(await tx.get(linkedRef)).data();
   if(existing?.linkedStaffUid!==undefined&&existing.linkedStaffUid!==employee.uid)fail(409,'Vínculo de consultor indisponível.');
   if(existing?.accessState==='pending')return {ok:true,requestId:linkedUid};
   if(existing&&existing.accessState!=='rejected')fail(409,'Este funcionário já tem cadastro de consultor. Consulte o Master.');
   const record={...data,linkedStaffUid:employee.uid,active:false,accessState:'pending',createdAt:new Date().toISOString()};
   if(existing)tx.set(linkedRef,record);
   else tx.create(linkedRef,record);
   return {ok:true,requestId:linkedUid};
  });
}

export async function requestConsultantAccess(db,auth,b,authenticateEmployee){
 const name=clean(b.name,120),email=clean(b.email,200).toLowerCase();
 if(b.role!=='consultor'||name.length<3||/[\x00-\x1f<>]/.test(name)||!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))fail(400,'Informe nome completo e e-mail válidos.');
 const personal=consultantPersonalData(b);
 if(typeof b.password!=='string'||!b.password||b.password.length>128)fail(400,'Informe uma senha válida.');
 if(b.password.length<8){
  const employee=await authenticateEmployee?.(email,b.password);
  if(!employee)password(b.password);
  return requestLinkedConsultant(db,employee,{name,email,...personal});
 }
 const uid='consultor_'+randomUUID(),ref=db.collection(profiles).doc(uid);
 try{await auth.createUser({uid,email,password:b.password,displayName:name});}
 catch(error){
  if(error.code!=='auth/email-already-exists')throw error;
  const employee = await authenticateEmployee?.(email,b.password);
  if(!employee)fail(409,'Já existe uma conta ou solicitação para este e-mail. Se você é funcionário, informe a senha atual da sua conta.');
  return requestLinkedConsultant(db,employee,{name,email,...personal});
 }
 try{await db.runTransaction(async tx=>{tx.create(ref,{name,email,...personal,active:false,accessState:'pending',createdAt:new Date().toISOString()});});}
 catch(error){await auth.deleteUser(uid).catch(()=>{});throw error;}
 return {ok:true,requestId:uid};
}

export async function consultantCatalog(db){
 const snapshot=await db.collection(profiles).where('active','==',true).get();
 return snapshot.docs.map(doc=>({id:doc.id,name:doc.data().name})).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'));
}

export async function enrollmentReferral(db,tx,data,eligible){
 if(!data.enrollmentSource||!eligible)return {};
 if(data.enrollmentSource==='social')return {enrollmentSource:'social'};
 if(data.enrollmentSource!=='consultant')fail(400,'Escolha como conheceu o curso.');
 const consultantId=validId(data.consultantId);
 const consultant=await tx.get(db.collection(profiles).doc(consultantId));
 if(!consultant.data()?.active)fail(409,'Consultor indisponível. Atualize a lista e selecione novamente.');
 return {enrollmentSource:'consultant',consultantId};
}

export function writeReferral(tx,db,id,source,name,at,mode){
 if(source.consultantId)tx.create(db.collection(referrals).doc(id),{consultantId:source.consultantId,name,at,mode:mode||null,payments:{},allocations:{}});
}

export async function readReferral(db,tx,id){
 return tx.get(db.collection(referrals).doc(id));
}

export function recordReferralPayment(tx,referral,link,paid,payment,mode){
 if(!referral?.exists||link.position!==1||![1,2].includes(link.term))return;
 const row=referral.data();
 if(link.term===2&&mode!=='boleto')return;
 tx.update(referral.ref,{mode,payments:{...row.payments,[link.term]:{paid,method:labels[payment.billingType]?payment.billingType:''}}});
}

function earnings(row){
 const terms=row.mode==='boleto'?[1,2]:[1];
 return terms.map(term=>({term,cents:row.mode==='boleto'?10000:20000,paid:row.payments?.[term]?.paid===true,requestId:row.allocations?.[term]||null}));
}

const bonusGroupSize=10;
const bonusGroupCents=50000;

async function referralBonus(db,rows,payouts,read=ref=>ref.get()){
 const paidRows=await Promise.all(rows.docs.map(async doc=>{
  const row=doc.data();
  if(!earnings(row).every(entry=>entry.paid))return false;
  if(row.mode!=='card')return true;
  const contract=(await read(db.collection('se7EjaContracts').doc(doc.id))).data();
  if(contract?.cardInstallments===1)return true;
  if(contract?.cardInstallments!==2)return false;
  const second=(await read(db.collection('financeLogs').doc('eja_'+doc.id+'_1_card_2'))).data();
  return second?.ejaPaymentConfirmed??(second?.status==='PAGO'&&!second.asaasReview);
 }));
 const fullyPaid=paidRows.filter(Boolean).length;
 const earnedGroups=Math.floor(fullyPaid/bonusGroupSize);
 const reservedGroups=payouts.docs.reduce((total,doc)=>{
  const row=doc.data();
  return ['paid','requested'].includes(row.state)?total+(row.bonusGroups||0):total;
 },0);
 const availableGroups=Math.max(0,earnedGroups-reservedGroups);
 return {fullyPaid,earnedGroups,reservedGroups,availableGroups,availableCents:availableGroups*bonusGroupCents,
  progress:fullyPaid%bonusGroupSize,groupSize:bonusGroupSize,groupCents:bonusGroupCents};
}

function referralView(doc){
 const row=doc.data();
 const first=row.payments?.[1],second=row.payments?.[2];
 const status=row.mode==='boleto'?(first?.paid&&second?.paid?'2 parcelas pagas':first?.paid?'1ª parcela paga':second?.paid?'2ª parcela paga':'Aguardando pagamento'):(first?.paid?'Pagamento confirmado':'Aguardando pagamento');
 return {id:doc.id,name:row.name,at:row.at,method:labels[row.mode==='cash'&&first?.method?first.method:row.mode]||'Não informado',status,earnings:earnings(row)};
}

const openAsaasStatuses=new Set(['PENDING','OVERDUE']);
const ejaInvoiceId=(studentId,term)=>'eja_'+studentId+'_'+term;
const boletoTerms=row=>row.mode==='boleto'?[1,2].filter(term=>row.payments?.[term]?.paid!==true):[];

function openBoletoInvoice(invoice,studentId,term){
 return invoice?.studentId===studentId&&invoice.ejaManaged===true&&invoice.ejaTerm===term&&
  invoice.asaasPaymentId&&!invoice.ejaPaymentConfirmed&&!invoice.dataPagamento&&!invoice.asaasReview&&
  !invoice.renegotiationLock&&!invoice.renegotiationMethod&&
  ['PENDENTE','VENCIDO'].includes(invoice.status)&&openAsaasStatuses.has(invoice.asaasStatus);
}

async function boletoPdf(bankSlipUrl,term){
 const maxBytes=2*1024*1024; // O PDF em base64 precisa caber na resposta JSON da Vercel.
 const unavailable=()=>fail(502,'Não foi possível preparar o PDF do Asaas. Tente novamente.');
 const signal=AbortSignal.timeout(12000);
 let url=new URL(bankSlipUrl);
 try{
  for(let redirects=0;redirects<=3;redirects++){
   if(url.protocol!=='https:'||url.port||url.username||url.password||
      !(url.hostname==='asaas.com'||url.hostname.endsWith('.asaas.com')))return unavailable();
   const response=await fetch(url,{headers:{Accept:'application/pdf'},redirect:'manual',signal});
   if([301,302,303,307,308].includes(response.status)){
    const location=response.headers.get('location');
    await response.body?.cancel();
    if(!location)return unavailable();
    url=new URL(location,url);
    continue;
   }
   if(!response.ok||!response.body||Number(response.headers.get('content-length'))>maxBytes){
    await response.body?.cancel();
    return unavailable();
   }
   const reader=response.body.getReader(),chunks=[];
   let size=0;
   for(;;){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.byteLength;
    if(size>maxBytes){
     await reader.cancel();
     return unavailable();
    }
    chunks.push(value);
   }
   const pdf=Buffer.concat(chunks,size);
   if(pdf.subarray(0,5).toString('ascii')!=='%PDF-')return unavailable();
   return {base64:pdf.toString('base64'),name:'boleto-eja-parcela-'+term+'.pdf'};
  }
 }catch{return unavailable();}
 return unavailable();
}

async function consultantBoleto(db,b,u){
 if(u.role!=='consultor')fail(403,'Acesso exclusivo do consultor.');
 const studentId=validId(b.studentId),term=b.term;
 if(term!==1&&term!==2)fail(400,'Parcela inválida.');
 const [profile,referral]=await Promise.all([
  db.collection(profiles).doc(u.uid).get(),
  db.collection(referrals).doc(studentId).get()
 ]);
 if(!profile.data()?.active)fail(403,'Consultor inativo.');
 const row=referral.data();
 if(row?.consultantId!==u.uid)fail(404,'Indicação não encontrada.');
 if(!boletoTerms(row).includes(term))fail(409,'Esta parcela não tem boleto em aberto.');

 const invoiceId=ejaInvoiceId(studentId,term);
 const [invoiceDoc,linkDoc]=await Promise.all([
  db.collection('financeLogs').doc(invoiceId).get(),
  db.collection('se7AsaasInvoices').doc(invoiceId).get()
 ]);
 const invoice=invoiceDoc.data(),link=linkDoc.data();
 if(!openBoletoInvoice(invoice,studentId,term)||link?.studentId!==studentId||
    link.invoiceId!==invoiceId||link.state!=='linked'||link.superseded||!link.customerId||
    link.paymentId!==invoice.asaasPaymentId){
  fail(409,'Boleto indisponível para esta parcela. Atualize as indicações ou consulte o financeiro.');
 }

 const payment=await asaasApi('/payments/'+encodeURIComponent(validId(link.paymentId)));
 if(payment.id!==link.paymentId||payment.customer!==link.customerId||payment.deleted||
    payment.billingType!=='BOLETO'||!openAsaasStatuses.has(payment.status)||
    payment.dueDate!==invoice.date||cents(payment.originalValue??payment.value)!==cents(invoice.amount)){
  fail(409,'O Asaas não confirmou um boleto em aberto para esta parcela. Atualize as indicações ou consulte o financeiro.');
 }
 const {bankSlipUrl}=paymentSummary(payment);
 if(!bankSlipUrl)fail(409,'O Asaas ainda não disponibilizou o PDF deste boleto.');
 return b.format==='pdf'?boletoPdf(bankSlipUrl,term):{bankSlipUrl};
}

async function referralDashboardView(db,doc){
 const view=referralView(doc);
 const row=doc.data();
 const prefix='eja_'+doc.id;
 const invoiceIds=[];
 if(row.payments?.[1]?.paid)invoiceIds.push(prefix+'_1');
 if(row.mode==='boleto'&&row.payments?.[2]?.paid)invoiceIds.push(prefix+'_2');
 if(row.mode==='card'&&row.payments?.[1]?.paid)invoiceIds.push(prefix+'_1_card_2');
 const terms=boletoTerms(row);
 const getInvoice=id=>db.collection('financeLogs').doc(id).get();
 const [invoices,pending]=await Promise.all([
  Promise.all(invoiceIds.map(getInvoice)),
  Promise.all(terms.map(term=>getInvoice(ejaInvoiceId(doc.id,term))))
 ]);
 const boletos=terms.flatMap((term,index)=>{
  const invoice=pending[index].data();
  return openBoletoInvoice(invoice,doc.id,term)?[{term,amountCents:cents(invoice.amount),dueDate:invoice.date}]:[];
 });
 const confirmed=invoices.map(invoice=>invoice.data()).filter(invoice=>
  invoice?.studentId===doc.id&&(invoice.ejaPaymentConfirmed??(invoice.status==='PAGO'&&!invoice.asaasReview)));
 const amounts=confirmed.map(invoice=>invoice.asaasPaidValueCents);
 const dates=confirmed.map(invoice=>invoice.dataPagamento).filter(value=>typeof value==='string'&&/^\d{4}-\d{2}-\d{2}/.test(value)).sort();
 return {...view,...(boletos.length?{boletos}:{}),paymentAt:dates.at(-1)||null,
  paidCents:amounts.length&&amounts.every(Number.isSafeInteger)?amounts.reduce((sum,value)=>sum+value,0):null};
}

const pixTypes=new Set(['cpf','cnpj','email','phone','random']);

function personalProfile(profile){
 const {name,email,cpf,birthDate,address,addressDetails}=profile;
 return {name,email,cpf:cpf||'',birthDate:birthDate||'',address:address||'',addressDetails:addressDetails||null,
  phone:profile.phone||'',pix:profile.pix||'',pixType:pixTypes.has(profile.pixType)?profile.pixType:''};
}

async function personalProfileAction(db,b,user){
 if(user.role!=='consultor')fail(403,'Dados pessoais restritos ao consultor.');
 const ref=db.collection(profiles).doc(user.uid);
 if(b.action==='eja-consultant-personal-get'){
  const profile=(await ref.get()).data();
  if(!profile?.active)fail(403,'Consultor inativo.');
  return personalProfile(profile);
 }
 const {name,phone}=validateProfile({name:b.name,phone:b.phone});
 return db.runTransaction(async tx=>{
  const profile=(await tx.get(ref)).data();
  if(!profile?.active)fail(403,'Consultor inativo.');
  const changedPersonalData=(b.cpf||'')!==(profile.cpf||'')||
   (b.birthDate||'')!==(profile.birthDate||'')||
   ['cep','street','number','district','city','state'].some(key=>(b.address?.[key]||'')!==(profile.addressDetails?.[key]||''));
  const changes={name,phone,...(changedPersonalData?consultantPersonalData(b):{})};
  if(Object.hasOwn(b,'pix')||Object.hasOwn(b,'pixType')){
   const pix=typeof b.pix==='string'?b.pix.trim():'';
   const pixType=b.pixType||'';
   if(pix.length>150||/[\x00-\x1f\s]/.test(pix)||pixType&&!pixTypes.has(pixType)||pixType&&!pix){
    fail(400,'Informe uma chave Pix e um tipo válidos.');
   }
   if(pix&&!pixType&&(pix!==profile.pix||profile.pixType))fail(400,'Selecione o tipo de chave Pix.');
   Object.assign(changes,{pix,pixType});
  }
  tx.update(ref,changes);
  return personalProfile({...profile,...changes});
 });
}

export async function consultantPreview(db,b,actor){
 if(actor.role!=='master')fail(403,'Visualização exclusiva do Master.');
 const uid=validId(b.consultantId);
 const profile=(await db.collection(profiles).doc(uid).get()).data();
 if(!profile?.active)fail(404,'Consultor indisponível para visualização.');
 const viewer={uid,role:'consultor',profile};
 if(b.operation==='dashboard'){
  const dashboard=await consultantAction(db,{action:'eja-consultant-dashboard'},viewer);
  return {...dashboard,name:profile.name,photo:profile.photo||'',email:profile.email||''};
 }
 if(b.operation==='artwork-list')return consultantArtworkAction(db,{action:'eja-consultant-artwork-list'},viewer);
 if(b.operation==='artwork-get')return consultantArtworkAction(db,{action:'eja-consultant-artwork-get',id:b.id},viewer);
 if(b.operation==='personal-get'||b.operation==='personal-save')return personalProfileAction(db,{...b,action:'eja-consultant-'+b.operation},viewer);
 if(b.operation==='alerts')return consultantAction(db,{action:'eja-consultant-alerts'},viewer);
 if(b.operation==='pix-save')return consultantAction(db,{action:'eja-consultant-pix-save',pix:b.pix},viewer);
 if(b.operation==='photo-save')return consultantAction(db,{action:'eja-consultant-photo-save',photo:b.photo},viewer);
 if(b.operation==='boleto-get')return consultantBoleto(db,b,viewer);
 if(b.operation==='payout-receipt-get')return consultantAction(db,{action:'eja-consultant-payout-receipt-get',id:b.id},viewer);
 if(b.operation==='request')return consultantAction(db,{
  action:'eja-consultant-request',ids:b.ids,all:b.all,expectedCents:b.expectedCents,requestId:b.requestId
 },{...viewer,requestedBy:actor.uid});
 fail(400,'Operação do consultor inválida.');
}

export async function consultantAction(db,b,u){
 const action=b.action;
 if(action==='eja-consultant-boleto-get')return consultantBoleto(db,b,u);
 if(action==='eja-consultant-personal-get'||action==='eja-consultant-personal-save')return personalProfileAction(db,b,u);
 if(action==='eja-consultant-alerts'){
  if(u.role!=='consultor')fail(403,'Acesso exclusivo do consultor.');
  const referrals=await db.collection('se7EjaReferrals').where('consultantId','==',u.uid).get();
  return {rows:referrals.docs.map(doc=>{
   const {name,at}=doc.data();
   return {id:doc.id,name,at};
  }).filter(row=>typeof row.at==='string').sort((a,b)=>b.at.localeCompare(a.at)).slice(0,25)};
 }
 if(action==='eja-consultant-photo-save'){
  if(u.role!=='consultor')fail(403,'Somente o consultor pode alterar a própria foto.');
  if(typeof b.photo!=='string')fail(400,'Escolha uma foto válida.');
  const {photo}=validateProfile({name:'Consultor EJA',photo:b.photo});
  const ref=db.collection(profiles).doc(u.uid);
  await db.runTransaction(async tx=>{
   if(!(await tx.get(ref)).data()?.active)fail(403,'Consultor inativo.');
   tx.update(ref,{photo});
  });
  return {photo};
 }
 if(action==='eja-consultant-payout-receipt-get'){
  if(!['master','financeiro','consultor'].includes(u.role))fail(403,'Acesso restrito.');
  const id=validId(b.id);
  const request=(await db.collection(requests).doc(id).get()).data();
  if(!request||u.role==='consultor'&&request.consultantId!==u.uid)fail(404,'Comprovante não encontrado.');
  if(request.state!=='paid'||!request.hasReceipt)fail(404,'Comprovante não encontrado.');
  const file=(await db.collection('se7EjaPayoutReceipts').doc(id).get()).data();
  if(!file)fail(404,'Comprovante não encontrado.');
  return {name:file.name,mime:file.mime,base64:file.base64};
 }
 if(action==='eja-consultant-dashboard'||action==='eja-consultant-request'||action==='eja-consultant-pix-save'){
  if(u.role!=='consultor')fail(403,'Acesso exclusivo do consultor.');
  const profile=db.collection(profiles).doc(u.uid);
  const ownRows=db.collection(referrals).where('consultantId','==',u.uid);
  const ownRequests=db.collection(requests).where('consultantId','==',u.uid);
  if(action==='eja-consultant-pix-save'){
   const pix=clean(b.pix,150);
   if(!pix||/[\x00-\x1f\s]/.test(pix))fail(400,'Informe uma chave Pix válida.');
   await db.runTransaction(async tx=>{
    const current=(await tx.get(profile)).data();
    if(!current?.active)fail(403,'Consultor inativo.');
    tx.update(profile,{pix,...(pix!==current.pix?{pixType:''}:{})});
   });
   return {ok:true};
  }
  if(action==='eja-consultant-dashboard'){
   const [rows,payouts]=await Promise.all([ownRows.get(),ownRequests.get()]);
   return {pix:u.profile.pix||'',bonus:await referralBonus(db,rows,payouts),rows:(await Promise.all(rows.docs.map(doc=>referralDashboardView(db,doc)))).sort((a,b)=>b.at.localeCompare(a.at)),requests:payouts.docs.map(doc=>{
    const {at,state,cents,paidAt,paymentDate,hasReceipt,bonusGroups,bonusCents}=doc.data();return {id:doc.id,at,state,cents,paidAt:paidAt||null,paymentDate:paymentDate||null,hasReceipt:hasReceipt===true,...(bonusGroups?{bonusGroups,bonusCents}: {})};
   }).sort((a,b)=>b.at.localeCompare(a.at))};
  }
  const key=validId(b.requestId);
  const selected=b.all===true?null:new Set(Array.isArray(b.ids)?b.ids.map(validId):[]);
  if(selected&&!selected.size)fail(400,'Selecione ao menos uma indicação.');
  const request=db.collection(requests).doc(u.uid+'_'+key);
  return db.runTransaction(async tx=>{
   const [existing,account,rows]=await Promise.all([tx.get(request),tx.get(profile),tx.get(ownRows)]);
   if(existing.exists)return {id:request.id,cents:existing.data().cents};
   const profileData=account.data();
   if(!profileData?.active)fail(403,'Consultor inativo.');
   if(!profileData.pix)fail(400,'Cadastre sua chave Pix em Dados pessoais antes de solicitar.');
   const items=[];
   for(const doc of rows.docs){
    if(selected&&!selected.has(doc.id))continue;
    const available=earnings(doc.data()).filter(term=>term.paid&&!term.requestId);
    for(const term of available)items.push({id:doc.id,name:doc.data().name,term:term.term,cents:term.cents});
   }
   if(selected&&[...selected].some(id=>!items.some(item=>item.id===id)))fail(409,'Uma indicação selecionada já não está disponível. Atualize a lista.');
   const bonus=selected?null:await referralBonus(db,rows,await tx.get(ownRequests),ref=>tx.get(ref));
   const bonusGroups=bonus?.availableGroups||0;
   const bonusCents=bonus?.availableCents||0;
   if(!items.length&&!bonusGroups)fail(409,'Nenhuma comissão disponível para esta seleção.');
   const allocations=new Map();
   for(const item of items){
    if(!allocations.has(item.id))allocations.set(item.id,{});
    allocations.get(item.id)[item.term]=request.id;
   }
   if(allocations.size>450)fail(400,'Selecione até 450 indicações por solicitação.');
   for(const doc of rows.docs){
    if(allocations.has(doc.id))tx.update(doc.ref,{allocations:{...doc.data().allocations,...allocations.get(doc.id)}});
   }
   const cents=items.reduce((sum,item)=>sum+item.cents,bonusCents);
   if(cents!==b.expectedCents)fail(409,'O saldo mudou. Atualize o painel antes de confirmar.');
   // Serialize bonus reservations even when two requests have no commission rows to reserve.
   if(bonusGroups)tx.update(profile,{bonusRevision:(profileData.bonusRevision||0)+1});
   tx.create(request,{consultantId:u.uid,...(bonusGroups?{bonusGroups,bonusCents}:{}),...(u.requestedBy?{requestedBy:u.requestedBy}:{}),consultantName:profileData.name,pix:profileData.pix,at:new Date().toISOString(),state:'requested',items,cents});
   return {id:request.id,cents};
  });
 }

 if(!['master','financeiro'].includes(u.role))fail(403,'Acesso restrito à gestão.');
 if(action==='eja-consultant-payout-whatsapp')return payoutWhatsAppNotice(db,b.id);
 if(action==='eja-consultant-requests'){
  const rows=await db.collection(requests).get();
  return {requests:rows.docs.map(doc=>({id:doc.id,...doc.data()})).sort((a,b)=>b.at.localeCompare(a.at))};
 }
 if(action==='eja-consultant-payout-save'||action==='eja-consultant-request-cancel'){
  const cancel=action==='eja-consultant-request-cancel';
  const request=db.collection(requests).doc(validId(b.id));
  const paymentDate=b.paymentDate;
  if(!cancel&&(!/^\d{4}-\d{2}-\d{2}$/.test(paymentDate||'')||
   !Number.isFinite(Date.parse(paymentDate))||new Date(paymentDate).toISOString().slice(0,10)!==paymentDate||
   paymentDate>localDate(new Date())))fail(400,'Informe uma data de pagamento válida, até hoje.');
  const file=!cancel&&b.file?receiptFile(b.file):null;
  return db.runTransaction(async tx=>{
   const row=(await tx.get(request)).data();
   if(!row)fail(404,'Solicitação não encontrada.');
   if(row.state===(cancel?'cancelled':'paid'))return {ok:true};
   if(row.state!=='requested')fail(409,'Esta solicitação já foi encerrada.');
   const ids=[...new Set(row.items.map(item=>item.id))];
   const refs=await Promise.all(ids.map(id=>tx.get(db.collection(referrals).doc(id))));
   if(cancel){
    for(const doc of refs){
     if(!doc.exists)continue;
     const allocations=Object.fromEntries(Object.entries(doc.data().allocations||{}).filter(([,value])=>value!==request.id));
     tx.update(doc.ref,{allocations});
    }
    tx.update(request,{state:'cancelled',cancelledAt:new Date().toISOString(),cancelledBy:u.uid});
    return {ok:true};
   }
   const data=new Map(refs.map(doc=>[doc.id,doc.data()]));
   if(row.items.some(item=>!data.get(item.id)?.payments?.[item.term]?.paid||data.get(item.id).allocations?.[item.term]!==request.id)){
    fail(409,'Um pagamento do aluno mudou. Confira a solicitação antes do repasse.');
   }
   if(row.bonusGroups){
    const [referralsSnapshot,requestsSnapshot]=await Promise.all([
     tx.get(db.collection(referrals).where('consultantId','==',row.consultantId)),
     tx.get(db.collection(requests).where('consultantId','==',row.consultantId))
    ]);
    const bonus=await referralBonus(db,referralsSnapshot,requestsSnapshot,ref=>tx.get(ref));
    if(bonus.reservedGroups>bonus.earnedGroups)fail(409,'Um pagamento mudou e o bônus disponível foi reduzido. Confira a solicitação antes do repasse.');
   }
   if(file)tx.create(db.collection('se7EjaPayoutReceipts').doc(request.id),file);
   tx.update(request,{state:'paid',paidAt:new Date().toISOString(),paymentDate,paidBy:u.uid,hasReceipt:!!file});
   return {ok:true};
  });
 }
 if(u.role!=='master')fail(403,'Cadastro exclusivo do Master.');
 if(action==='eja-consultant-access-pending'){
  const pending=db.collection(profiles).where('accessState','==','pending');
  if(b.countOnly===true)return {count:(await pending.count().get()).data().count};
  const rows=await pending.get();
  return {rows:rows.docs.map(doc=>{
   const {name,email,cpf,address,addressDetails,birthDate,createdAt}=doc.data();
   return {id:doc.id,name,email,accessLabel:'Consultor EJA',cpf:cpf||'',address:address||'',addressDetails:addressDetails||null,birthDate:birthDate||'',createdAt};
  }).sort((a,b)=>b.createdAt.localeCompare(a.createdAt))};
 }
 if(action==='eja-consultant-access-approve'||action==='eja-consultant-access-reject'){
  const ref=db.collection(profiles).doc(validId(b.id)),approved=action.endsWith('-approve');
  return db.runTransaction(async tx=>{
   const account=(await tx.get(ref)).data(),next=approved?'approved':'rejected';
   if(!account)fail(404,'Solicitação não encontrada.');
   if(account.accessState===next)return {ok:true};
   if(account.accessState!=='pending')fail(409,'Esta solicitação já foi decidida.');
   tx.update(ref,{active:approved,accessState:next,decidedBy:u.uid,decidedAt:new Date().toISOString()});
   return {ok:true};
  });
 }
 if(action==='eja-consultant-list'){
  const rows=await db.collection(profiles).get();
  return {rows:rows.docs.flatMap(doc=>{
   const {name,email,cpf,address,birthDate,active,accessState}=doc.data();
   if(['pending','rejected'].includes(accessState))return [];
   return [{id:doc.id,name,email,cpf:cpf||'',address:address||'',birthDate:birthDate||'',active}];
  }).sort((a,b)=>a.name.localeCompare(b.name,'pt-BR'))};
 }
 if(action==='eja-consultant-state'){
  const ref=db.collection(profiles).doc(validId(b.id));
  if(typeof b.active!=='boolean')fail(400,'Situação inválida.');
  return db.runTransaction(async tx=>{
   const account=(await tx.get(ref)).data();
   if(!account)fail(404,'Consultor não encontrado.');
   if(['pending','rejected'].includes(account.accessState))fail(409,'Use a fila de solicitações de primeiro acesso.');
   tx.update(ref,{active:b.active});
   return {ok:true};
  });
 }
 fail(400,'Operação de consultor inválida.');
}
