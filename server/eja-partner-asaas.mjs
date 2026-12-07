import {createCipheriv,createDecipheriv,randomBytes,hkdfSync,createHash,timingSafeEqual} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const digits=v=>String(v||'').replace(/\D/g,'');
const collection='se7PartnerAsaasPrivate';
function key(){const secret=process.env.SE7_PARTNER_ASAAS_ENCRYPTION_KEY;if(!secret||Buffer.from(secret,'base64').length!==32)fail(503,'Proteção de credenciais ainda não configurada. Contate o suporte SE7.');return Buffer.from(secret,'base64');}
function seal(value,uid){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv);c.setAAD(Buffer.from(uid));const ciphertext=Buffer.concat([c.update(value,'utf8'),c.final()]);return {iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')};}
function unseal(v,uid){const c=createDecipheriv('aes-256-gcm',key(),Buffer.from(v.iv,'base64'));c.setAAD(Buffer.from(uid));c.setAuthTag(Buffer.from(v.tag,'base64'));return Buffer.concat([c.update(Buffer.from(v.ciphertext,'base64')),c.final()]).toString('utf8');}
async function request(token,path,method='GET',body){let response;try{response=await fetch('https://api.asaas.com/v3'+path,{method,headers:{access_token:token,'Content-Type':'application/json','User-Agent':'SE7-Gestao-Academica/1.0'},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(12000),redirect:'error'});}catch{fail(503,'Não foi possível consultar o Asaas. Tente novamente.');}if(!response.ok)fail(response.status===401||response.status===403?400:502,'O Asaas não autorizou a consulta. Confira a chave e as permissões.');return response.json();}
export async function integrationAction(db,b,u,access){
 if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
 const uid=u.uid,pr=db.collection('se7EjaPartners').doc(uid),ref=db.collection(collection).doc(uid),p=(await pr.get()).data();if(!p)fail(404,'Parceiro não encontrado.');
 const old=(await ref.get()).data();
 const view=x=>({state:x?.state||'not_connected',approval:x?.approval||null,checkedAt:x?.checkedAt||null,webhookConfigured:!!x?.webhookId,webhookVerified:!!x?.lastEventAt,receivingEnabled:false,demonstration:p.isDemo===true});
 if(b.action==='eja-partner-asaas-get')return view(old);
 if(!['active','trial'].includes(access(p)))fail(403,'Licença indisponível.');
 if(p.isDemo){if(b.action==='eja-partner-asaas-simulate'){const state={state:'demo_validated',approval:'SIMULAÇÃO',checkedAt:new Date().toISOString()};await ref.set(state);return view(state);}fail(403,'Não envie credenciais reais no ambiente demonstrativo.');}
 if(!['eja-partner-asaas-connect','eja-partner-asaas-refresh'].includes(b.action))fail(400,'Operação inválida.');
 if(b.action.endsWith('-refresh')&&!old?.encrypted)fail(409,'Conecte uma conta primeiro.');
 key();const token=b.action.endsWith('-refresh')?unseal(old.encrypted,uid):String(b.apiKey||'').trim();
 if(token.length<20||token.length>512||/\s/.test(token)||token===process.env.ASAAS_API_KEY)fail(400,'Informe uma chave de produção própria da instituição.');
 const tax=digits(p.businessProfile?.taxId);if(tax.length!==14)fail(409,'Preencha o CNPJ da instituição antes de conectar.');
 const [info,status]=await Promise.all([request(token,'/myAccount/commercialInfo/'),request(token,'/myAccount/status/')]);
 if(digits(info.cpfCnpj)!==tax)fail(409,'O CNPJ da conta Asaas não corresponde ao cadastro da instituição.');
 const approval=String(status.general||'UNKNOWN');
 const fingerprint=createHash('sha256').update(token).digest('hex');
 // Reserve the account CNPJ to one partner. A different API key for the same account cannot bypass this index.
 const owner=db.collection('se7PartnerAsaasOwners').doc(tax);
 await db.runTransaction(async tx=>{const [o,current]=await Promise.all([tx.get(owner),tx.get(ref)]);if(o.exists&&o.data().uid!==uid)fail(409,'Conta já vinculada a outro parceiro.');if(current.exists&&current.data().taxId&&current.data().taxId!==tax)fail(409,'Alteração de titularidade requer suporte SE7.');tx.set(owner,{uid});tx.set(ref,{state:'validating',approval,checkedAt:new Date().toISOString(),encrypted:seal(token,uid),taxId:tax,fingerprint},{merge:true});});
 if(approval!=='APPROVED'){await ref.set({state:'pending_approval'},{merge:true});return view((await ref.get()).data());}
 const webhookToken=createHash('sha256').update(Buffer.from(hkdfSync('sha256',key(),Buffer.from(uid),Buffer.from('se7-partner-webhook-v1'),32))).digest('hex');
 const url='https://sistema-escolar-se7-escola.vercel.app/api/asaas-webhook?partner='+encodeURIComponent(uid);
 const email=p.businessProfile?.contactEmail||p.email;if(!email||!/^\S+@\S+\.\S+$/.test(email))fail(409,'Informe um e-mail de contato válido.');
 const events=['PAYMENT_CREATED','PAYMENT_UPDATED','PAYMENT_CONFIRMED','PAYMENT_RECEIVED','PAYMENT_OVERDUE','PAYMENT_DELETED','PAYMENT_REFUNDED','PAYMENT_REFUND_IN_PROGRESS','PAYMENT_CHARGEBACK_REQUESTED','PAYMENT_CHARGEBACK_DISPUTE'];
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
 if(typeof uid!=='string'||!/^parceiro_[A-Za-z0-9_-]{1,130}$/.test(uid))fail(400,'Parceiro inválido.');
 const ref=db.collection(collection).doc(uid),d=(await ref.get()).data();
 if(!d?.encrypted||typeof provided!=='string')fail(403,'Webhook não autorizado.');
 const expected=createHash('sha256').update(Buffer.from(hkdfSync('sha256',key(),Buffer.from(uid),Buffer.from('se7-partner-webhook-v1'),32))).digest('hex');
 const a=Buffer.from(provided),z=Buffer.from(expected);if(a.length!==z.length||!timingSafeEqual(a,z))fail(403,'Webhook não autorizado.');
 if(!b||typeof b.id!=='string'||!/^[-_A-Za-z0-9.]{1,200}$/.test(b.id)||typeof b.event!=='string')fail(400,'Evento inválido.');
 // Ignore unrelated payments. Only record notifications; never mark tuition as paid without a registered local charge.
 const event=ref.collection('events').doc(createHash('sha256').update(b.id).digest('hex'));
 await db.runTransaction(async tx=>{const old=await tx.get(event);if(old.exists)return;const paymentId=typeof b.payment?.id==='string'?b.payment.id.slice(0,160):'';tx.create(event,{event:b.event.slice(0,100),paymentId,receivedAt:new Date().toISOString(),state:'received_unreconciled'});tx.update(ref,{lastEventAt:new Date().toISOString()});});
 return true;
}
