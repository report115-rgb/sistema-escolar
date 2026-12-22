/* Mostra a versão do conteúdo efetivamente carregado; o manifesto não é cacheado. */
(()=>{
 const root=document.documentElement;
 const loaded=root.dataset.se7Build||'';
 const valid=value=>typeof value==='string'&&/^(?:\d+\.\d+\.\d+(?:\+[a-f0-9]{8})?|\d{4}\.\d{2}\.\d{2}\.\d{6})$/.test(value);
 let inFlight=false;
 function updateLabels(manifest){
  document.querySelectorAll('[data-se7-version]').forEach(el=>{
   const app=manifest?.apps?.[el.dataset.se7Version],latest=app?.version;
   const current=valid(loaded)?loaded:valid(latest)?latest:null;
   if(current)el.textContent='v'+current;
   if(valid(loaded)&&valid(latest)&&loaded!==latest){
    el.title='Nova versão disponível: v'+latest+'. Atualize a página quando concluir sua atividade.';
    el.setAttribute('aria-label','Versão carregada v'+loaded+'. Nova versão disponível v'+latest);
   }else if(current){
    el.title=manifest?.release?.commit?'Revisão: '+manifest.release.commit.slice(0,12):'Versão '+current;
    el.setAttribute('aria-label','Versão '+current);
   }
  });
 }
 async function refresh(){
  if(inFlight)return;
  inFlight=true;
  try{const response=await fetch('/assets/se7-versions.json?rev='+encodeURIComponent(Date.now()),{cache:'no-store'});if(response.ok)updateLabels(await response.json());}
  catch{ /* A versão embutida no HTML continua válida offline. */ }
  finally{inFlight=false;}
 }
 updateLabels(null);
 void refresh();
 // Reconfere quando o usuário retorna ao aplicativo, sem recarregar uma prova ou sessão em andamento.
 document.addEventListener('visibilitychange',()=>{if(!document.hidden)void refresh();});
 window.addEventListener('pageshow',()=>void refresh());
})();
