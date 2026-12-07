import {createCipheriv,createDecipheriv,randomBytes,hkdfSync,createHash,timingSafeEqual} from 'node:crypto';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const digits=v=>String(v||'').replace(/\D/g,'');
const collection='se7PartnerAsaasPrivate';
function key(){const secret=process.env.SE7_PARTNER_ASAAS_ENCRYPTION_KEY;if(!secret||Buffer.from(secret,'base64').length!==32)fail(503,'Proteção de credenciais ainda não configurada. Contate o suporte SE7.');return Buffer.from(secret,'base64');}
function seal(value,uid){const iv=randomBytes(12),c=createCipheriv('aes-256-gcm',key(),iv);c.setAAD(Buffer.from(uid));const ciphertext=Buffer.concat([c.update(value,'utf8'),c.final()]);return {iv:iv.toString('base64'),tag:c.getAuthTag().toString('base64'),ciphertext:ciphertext.toString('base64')};}
function unseal(v,uid){const c=createDecipheriv('aes-256-gcm',key(),Buffer.from(v.iv,'base64'));c.setAAD(Buffer.from(uid));c.setAuthTag(Buffer.from(v.tag,'base64'));return Buffer.concat([c.update(Buffer.from(v.ciphertext,'base64')),c.final()]).toString('utf8');}
async function request(token,path){let response;try{response=await fetch('https://api.asaas.com/v3'+path,{headers:{access_token:token,'User-Agent':'SE7-Gestao-Academica/1.0'},signal:AbortSignal.timeout(12000),redirect:'error'});}catch{fail(503,'Não foi possível consultar o Asaas. Tente novamente.');}if(!response.ok)fail(response.status===401||response.status===403?400:502,'O Asaas não autorizou a consulta. Confira a chave e as permissões.');return response.json();}
export async function integrationAction(db,b,u,access){
 if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
 const uid=u.uid,pr=db.collection('se7EjaPartners').doc(uid),ref=db.collection(collection).doc(uid),p=(await pr.get()).data();if(!p)fail(404,'Parceiro não encontrado.');
 const old=(await ref.get()).data();
 const view=x=>({state:x?.state||'not_connected',approval:x?.approval||null,checkedAt:x?.checkedAt||null,receivingEnabled:false,demonstration:p.isDemo===true});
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
 const approval=String(status.general||'UNKNOWN');const state={state:approval==='APPROVED'?'validated':'pending_approval',approval,checkedAt:new Date().toISOString(),encrypted:seal(token,uid),taxId:tax};
 await ref.set(state);return view(state);
}
