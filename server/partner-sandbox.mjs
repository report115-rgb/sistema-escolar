const productionProject='sistema-escolar-nuvem';
export const partnerSandbox=()=>process.env.SE7_PARTNER_ASAAS_MODE==='sandbox';

export function partnerSandboxConfig(){
 if(!partnerSandbox())return null;
 const raw=process.env.SE7_PARTNER_SANDBOX_FIREBASE_WEB_CONFIG;
 const config=raw&&JSON.parse(raw);
 const origin=process.env.SE7_PARTNER_ASAAS_SANDBOX_ORIGIN;
 if(!config||config.projectId===productionProject||!/^https:\/\/(?:se7-matriz-teste|se7-comercial)(?:-[a-z0-9-]+)?\.vercel\.app$/i.test(origin||'')||
    !/^[a-z][a-z0-9-]{5,29}$/.test(config.projectId||'')||
    config.authDomain!==config.projectId+'.firebaseapp.com'||
    ![config.projectId+'.firebasestorage.app',config.projectId+'.appspot.com'].includes(config.storageBucket)||
    !/^\d+$/.test(config.messagingSenderId||'')||!/^AIza[A-Za-z0-9_-]+$/.test(config.apiKey||'')||
    !new RegExp('^1:'+config.messagingSenderId+':web:[a-f0-9]+$').test(config.appId||''))
  throw new Error('Configure Firebase e domínio separados para homologação Asaas.');
 if(process.env.ASAAS_ENABLED==='true'||process.env.ASAAS_API_KEY||process.env.SE7_EMAIL_ENABLED==='true')
  throw new Error('Integrações centrais devem estar desativadas na homologação Asaas.');
 return {...config,origin};
}

export function sandboxWebSource(text,config){
 return text.replace(/343442411308:web:e4500b862fa29b6b326689/g,config.appId.slice(2))
  .replace(/343442411308/g,config.messagingSenderId)
  .replace(/sistema-escolar-nuvem\.firebasestorage\.app/g,config.storageBucket)
  .replace(/sistema-escolar-nuvem\.firebaseapp\.com/g,config.authDomain)
  .replace(/sistema-escolar-nuvem/g,config.projectId)
  .replace(/AIzaSyBeJ-fqzwiQt0PZEKQ6e8zAPSuh7WRuaHo/g,config.apiKey);
}
