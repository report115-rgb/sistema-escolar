import {services} from '../server/admin.mjs';
import {tokenMatches} from '../server/asaas.mjs';
import {runMonthlyBilling} from '../server/eja-partner-monthly.mjs';

export default async function handler(req,res){
 res.setHeader('Cache-Control','no-store');
 if(req.method!=='GET')return res.status(405).json({error:'Método não permitido.'});
 const secret=process.env.CRON_SECRET||'';
 if(secret.length<32||!tokenMatches(req.headers.authorization,'Bearer '+secret))
  return res.status(401).json({error:'Acesso não autorizado.'});
 try{return res.status(200).json(await runMonthlyBilling(services().db));}
 catch(error){console.error('Boleto mensal parceiros EJA',error.status||500);return res.status(500).json({error:'Não foi possível processar as mensalidades.'});}
}
