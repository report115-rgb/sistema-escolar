(() => {
 const button=document.getElementById('se7-matriz-push-toggle');
 const status=document.getElementById('se7-matriz-push-status');
 const bell=document.getElementById('se7-master-alert-trigger');
 if(!button||!status||!bell)return;
 const workers=navigator.serviceWorker;
 const supported=workers&&'PushManager' in window&&'Notification' in window;
 const consultant=button.hasAttribute('data-consultant-push');
 const allowed=()=>consultant?!button.hidden:typeof usuarioMasterAtivo==='function'&&usuarioMasterAtivo();
 const registration=()=>workers.register('/matriz-sw.js',{scope:location.pathname});
 let enabled=false;
 let busy=false;
 const blocked='Notificações bloqueadas neste navegador. No Chrome, toque no ícone à esquerda do endereço, abra Permissões e permita Notificações. Depois volte ao sininho para ativar.';


 function render(message=''){
  button.textContent=enabled?'Desativar notificações neste dispositivo':'Ativar notificações neste dispositivo';
  button.disabled=busy||!supported||(Notification.permission==='denied'&&!enabled);
  status.textContent=message;
 }

 async function refresh(){
  if(!allowed()||!supported||busy)return;
  if(Notification.permission!=='granted'){
   enabled=false;
   render(Notification.permission==='denied'?blocked:'');
   return;
  }
  try{
   const reg=await workers.getRegistration(location.pathname);
   const subscription=await reg?.pushManager.getSubscription();
   enabled=!!subscription&&(await SE7.api('matriz-push-status',{endpoint:subscription.endpoint})).enabled;
   render();
  }catch{render('Não foi possível consultar as notificações do dispositivo.');}
 }

 async function disable(){
  const reg=await workers.getRegistration(location.pathname);
  const subscription=await reg?.pushManager.getSubscription();
  if(!subscription)return;
  try{await SE7.api('matriz-push-unsubscribe',{endpoint:subscription.endpoint});}
  finally{await subscription.unsubscribe();}
  enabled=false;
 }

 button.addEventListener('click',async()=>{
  if(!allowed()||busy||!supported)return;
  busy=true;
  render();
  try{
   if(enabled){
    await disable();
    render('Notificações desativadas neste dispositivo.');
   }else{
    const permission=Notification.permission==='default'?await Notification.requestPermission():Notification.permission;
    if(permission!=='granted'){
     render(permission==='denied'?blocked:'Permissão pendente. Toque em Ativar e escolha Permitir quando o navegador perguntar.');
     return;
    }
    const {publicKey}=await SE7.api('matriz-push-key');
    const reg=await registration();
    const subscription=await reg.pushManager.getSubscription()||
     await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
    await SE7.api('matriz-push-subscribe',{path:location.pathname,subscription:subscription.toJSON()});
    enabled=true;
    render('Notificações ativadas neste dispositivo.');
   }
  }catch{render('Não foi possível alterar as notificações. Tente novamente.');}
  finally{busy=false;button.disabled=!supported||(Notification.permission==='denied'&&!enabled);}
 });

 if(!supported){render('Neste aparelho, use um navegador compatível. No iPhone, abra o sistema pelo ícone da tela inicial.');return;}
 window.SE7MatrizPush={disable};
 bell.addEventListener('click',refresh);
 document.addEventListener('visibilitychange',()=>{
  if(!document.hidden&&bell.getAttribute('aria-expanded')==='true')refresh();
 });
 navigator.permissions?.query({name:'notifications'}).then(permission=>{
  permission.addEventListener('change',refresh);
 }).catch(()=>{});


 let pending=new URLSearchParams(location.hash.slice(1)).get('aviso');
 function openPending(){
  if(!pending||!allowed())return;
  const category=pending;pending=null;
  if(location.hash.startsWith('#aviso='))history.replaceState(null,'',location.pathname+location.search);
  window.dispatchEvent(new CustomEvent('se7:matriz-push-open',{detail:{category}}));
 }
 workers.addEventListener('message',event=>{
  if(event.data?.type!=='se7-matriz-push-open')return;
  pending=event.data.category;
  openPending();
 });
 window.addEventListener('se7:account-updated',openPending);
 window.addEventListener('load',openPending);
})();
