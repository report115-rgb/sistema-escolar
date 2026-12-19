(() => {
 const button=document.getElementById('se7-matriz-push-toggle');
 const status=document.getElementById('se7-matriz-push-status');
 const bell=document.getElementById('se7-master-alert-trigger');
 if(!button||!status||!bell)return;
 const workers=navigator.serviceWorker;
 const supported=workers&&'PushManager' in window&&'Notification' in window;
 const consultant=button.hasAttribute('data-consultant-push');
 const allowed=()=>consultant?!button.hidden:typeof usuarioMasterAtivo==='function'&&usuarioMasterAtivo();
 const scope=new URL(location.pathname,location.origin).href;
 const workerUrl=new URL('/matriz-sw.js',location.origin).href;
 const testButton=document.createElement('button');
 testButton.type='button';
 testButton.className=button.className;
 testButton.textContent='Enviar notificação de teste';
 testButton.hidden=true;
 button.after(testButton);

 let enabled=false;
 let busy=false;
 const permissionMessage='O navegador bloqueou os avisos deste site. No Chrome, toque no ícone à esquerda do endereço → Permissões → Notificações → Permitir. Volte ao sininho para ativar. Se a opção estiver indisponível, confira Configurações do Android → Apps → Chrome → Notificações.';

 function render(message=''){
  const blocked=supported&&Notification.permission==='denied';
  button.textContent=blocked?'Permissão de notificações bloqueada':enabled?'Desativar notificações neste dispositivo':'Ativar notificações neste dispositivo';
  button.disabled=busy||!supported||blocked;
  testButton.hidden=!enabled||blocked||!allowed();
  testButton.disabled=busy;
  status.textContent=blocked?permissionMessage:message;
 }

 async function ownRegistration(){
  const reg=await workers.getRegistration(scope);
  return reg?.scope===scope&&[reg.active,reg.waiting,reg.installing].some(worker=>worker?.scriptURL===workerUrl)?reg:null;
 }

 async function prepareRegistration(){
  const reg=await workers.register(workerUrl,{scope});
  if(reg.active?.scriptURL===workerUrl&&reg.active.state==='activated')return reg;
  const worker=reg.installing||reg.waiting||reg.active;
  if(!worker)throw Error('Serviço de notificações indisponível.');
  await new Promise((resolve,reject)=>{
   const timeout=setTimeout(()=>finish(false),10000);
   function finish(active){
    clearTimeout(timeout);
    worker.removeEventListener('statechange',check);
    if(active)resolve();
    else reject(Error('Serviço de notificações inativo.'));
   }
   function check(){
    if(worker.state==='activated')finish(true);
    else if(worker.state==='redundant')finish(false);
   }
   worker.addEventListener('statechange',check);
   check();
  });
  return reg;
 }

 async function refresh(){
  if(!allowed()||!supported||busy)return;
  if(Notification.permission!=='granted'){
   enabled=false;
   render();
   return;
  }
  try{
   const reg=await ownRegistration();
   const subscription=await reg?.pushManager.getSubscription();
   const confirmed=!!subscription&&(await SE7.api('matriz-push-status',{endpoint:subscription.endpoint})).enabled;
   if(busy||!allowed())return;
   enabled=Notification.permission==='granted'&&confirmed;
   render();
  }catch{if(!busy)render('Não foi possível consultar as notificações do dispositivo.');}
 }

 async function disable(){
  const reg=await ownRegistration();
  const subscription=await reg?.pushManager.getSubscription();
  if(!subscription){enabled=false;return;}
  try{await SE7.api('matriz-push-unsubscribe',{endpoint:subscription.endpoint});}
  finally{await subscription.unsubscribe();enabled=false;}
 }

 button.addEventListener('click',async()=>{
  if(!allowed()||busy||!supported||Notification.permission==='denied')return;
  busy=true;
  let feedback='',stage='desativar os avisos neste dispositivo';
  render();
  try{
   if(enabled){
    await disable();
    feedback='Notificações desativadas neste dispositivo.';
   }else{
    stage='solicitar a permissão do navegador';
    const permission=Notification.permission==='granted'?'granted':await Notification.requestPermission();
    if(permission!=='granted'){
     if(permission==='default')feedback='Toque em Permitir quando o Chrome pedir autorização.';
     return;
    }
    stage='obter a chave de notificações do Matriz';
    const {publicKey}=await SE7.api('matriz-push-key');
    stage='preparar o serviço de avisos neste navegador';
    const reg=await prepareRegistration();
    stage='inscrever este dispositivo no serviço de avisos';
    const subscription=await reg.pushManager.getSubscription()||
     await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:publicKey});
    stage='salvar a inscrição no Matriz';
    const result=await SE7.api('matriz-push-subscribe',{path:location.pathname,subscription:subscription.toJSON()});
    if(result?.enabled!==true)throw Error('Inscrição sem confirmação.');
    enabled=true;
    feedback='Notificações ativadas neste dispositivo. Envie um teste para conferir a entrega.';
   }
  }catch{feedback='Falha ao '+stage+'. Tente novamente.';}
  finally{busy=false;render(feedback);}
 });

 testButton.addEventListener('click',async()=>{
  if(!allowed()||busy||!enabled||Notification.permission!=='granted')return;
  busy=true;
  render('Enviando notificação de teste…');
  let feedback;
  try{
   const registration=await ownRegistration();
   const subscription=await registration?.pushManager.getSubscription();
   if(!subscription){enabled=false;throw Error('Ative as notificações neste dispositivo para enviar um teste.');}
   await SE7.api('matriz-push-test',{endpoint:subscription.endpoint});
   feedback='Teste enviado. Confira a notificação do SE7 na barra de notificações do Android.';
  }catch(error){feedback=error.message;}
  finally{busy=false;render(feedback);}
 });

 if(!supported){render('Neste aparelho, use um navegador compatível. No iPhone, abra o sistema pelo ícone da tela inicial.');return;}
 window.SE7MatrizPush={disable};
 bell.addEventListener('click',refresh);
 function refreshOpenPanel(){
  if(!document.hidden&&bell.getAttribute('aria-expanded')==='true')void refresh();
 }
 document.addEventListener('visibilitychange',refreshOpenPanel);
 window.addEventListener('focus',refreshOpenPanel);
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
