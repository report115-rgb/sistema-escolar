import {partnerMonthlyWebhook} from '../server/eja-partner-monthly.mjs';
import {receivePartnerWebhook} from '../server/eja-partner-asaas.mjs';
import {partnerSlotsWebhook} from '../server/eja-partner-slots.mjs';
import {publishMatrizPayment} from '../server/matriz-push.mjs';
import * as ejaBilling from '../server/eja-billing.mjs';
import {modularPaymentWebhook} from '../server/eja-modular-payment.mjs';
import {services} from '../server/admin.mjs';
import {applyWebhook,tokenMatches,config} from '../server/asaas.mjs';
export default async function handler(req,res){res.setHeader('Cache-Control','no-store');try{
 if(req.method!=='POST')return res.status(405).json({error:'Use POST.'});
 if(req.query?.partner!==undefined){const b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||JSON.stringify(b).length>262144)return res.status(400).json({error:'Evento inválido.'});const {db}=services();await receivePartnerWebhook(db,req.query.partner,req.headers['asaas-access-token'],b);return res.status(200).json({received:true});}
 if(!config().enabled||!process.env.ASAAS_WEBHOOK_TOKEN)return res.status(503).json({error:'Webhook não ativado.'});
 if(!tokenMatches(req.headers['asaas-access-token'],process.env.ASAAS_WEBHOOK_TOKEN))return res.status(403).json({error:'Token inválido.'});
 const b=typeof req.body==='string'?JSON.parse(req.body):req.body;if(!b||JSON.stringify(b).length>262144)return res.status(400).json({error:'Evento inválido.'});
 const {db,auth}=services();if(await partnerMonthlyWebhook(db,b)||await partnerSlotsWebhook(db,b))return res.status(200).json({received:true});const payment=await applyWebhook(db,b);await ejaBilling.webhook(db,b);await modularPaymentWebhook(db,b);
 if(payment.ok&&['PAYMENT_RECEIVED','PAYMENT_CONFIRMED','PAYMENT_RECEIVED_IN_CASH'].includes(b.event)){
  try {
   const link=(await db.collection('se7AsaasPayments').doc(b.payment.id).get()).data();
   const invoice=link?.invoiceId&&(await db.collection('financeLogs').doc(link.invoiceId).get()).data();
   if(invoice?.dataPagamento&&!invoice.asaasReview&&/^PAGO(?:$|\s*\()/i.test(invoice.status||'')){
    await publishMatrizPayment(db,auth,b.payment.id,invoice);
   }
  } catch(error) {
   console.warn('SE7 Matriz Web Push: pagamento indisponível.',error.code || 'internal');
  }
 }return res.status(200).json({received:true});
 }catch(e){console.error('SE7 Asaas webhook',e.status||500);return res.status([400,403].includes(e.status)?e.status:500).json({error:'Evento não concluído. Tente novamente.'});}}
