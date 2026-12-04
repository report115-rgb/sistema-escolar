(() => {
 const $ = id => document.getElementById(id);
 const create = (tag,text) => {
  const element = document.createElement(tag);
  element.textContent = text;
  return element;
 };

 async function photoFrom(file) {
  if (file.size > 8000000) throw Error('Escolha uma foto de até 8 MB.');
  const bitmap = await createImageBitmap(file);
  try {
   const size = Math.min(bitmap.width,bitmap.height);
   const canvas = document.createElement('canvas');
   canvas.width = canvas.height = 160;
   const ctx = canvas.getContext('2d');
   ctx.fillStyle = '#fff';
   ctx.fillRect(0,0,160,160);
   ctx.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,160,160);
   return canvas.toDataURL('image/jpeg',.85);
  } finally {
   bitmap.close();
  }
 }

 async function offerNotifications(uid,openNotifications) {
  if(!navigator.serviceWorker||!('PushManager' in window)||!('Notification' in window)||
     Notification.permission==='denied')return;
  const key='se7-consultant-push-welcome:'+uid;
  try{if(localStorage.getItem(key))return;}catch{}
  const remember=()=>{try{localStorage.setItem(key,'1');}catch{}};
  try{
   const registration=await navigator.serviceWorker.getRegistration(location.pathname);
   const subscription=await registration?.pushManager.getSubscription();
   if(subscription&&(await SE7.api('matriz-push-status',{endpoint:subscription.endpoint})).enabled){
    remember();
    return;
   }
  }catch{
   // The activation button can retry the subscription when the user taps it.
  }
  const dialog=$('consultant-push-welcome');
  dialog.addEventListener('close',remember,{once:true});
  $('consultant-push-welcome-activate').onclick=event=>{
   event.stopPropagation();
   remember();
   dialog.close();
   openNotifications();
   $('se7-matriz-push-toggle').click();
  };
  dialog.showModal();
 }

 function start({name,photo,uid,preview=false,operation=(name,data)=>SE7.api('eja-consultant-'+name,data)}) {
  const sidebar=$('consultant-sidebar'),menu=$('consultant-menu-toggle'),backdrop=$('consultant-menu-backdrop');
  const tabs=[...sidebar.querySelectorAll('[data-consultant-section]')];
  const bell=$('se7-master-alert-trigger'),notice=$('consultant-notifications'),badge=$('consultant-alert-count');
  const account=$('consultant-account-toggle'),accountMenu=$('consultant-account-menu');
  const mark=$('consultant-alert-read'),list=$('consultant-alert-list'),edit=$('consultant-edit-photo');
  const accountImage=account.querySelector('img'),accountIcon=account.querySelector('i');
  const dateFormat=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'short',timeZone:'America/Fortaleza'});
  const storageKey='se7-consultant-enrollment-read:'+(preview?'master:':'')+uid;
  let currentPhoto=photo||'',lastRead='',alerts=[],refreshing=false;
  const openPersonal=SE7ConsultantPersonal.start(operation,updatedName=>{
   $('consultant-account-name').textContent=updatedName;
   $('consultant-title').textContent=(preview?'Painel do consultor · ':'Minhas indicações · ')+updatedName;
  });
  try{lastRead=localStorage.getItem(storageKey)||'';}catch{}

  function renderPhoto() {
   accountImage.hidden=!currentPhoto;
   accountIcon.hidden=Boolean(currentPhoto);
   if(currentPhoto)accountImage.src=currentPhoto;
   else accountImage.removeAttribute('src');
  }

  function openMenu(open) {
   document.body.classList.toggle('consultant-nav-open',open);
   menu.setAttribute('aria-expanded',String(open));
   backdrop.hidden=!open;
  }

  function select(id) {
   for(const tab of tabs){
    const active=tab.dataset.consultantSection===id;
    $(tab.dataset.consultantSection).hidden=!active;
    if(active)tab.setAttribute('aria-current','page');
    else tab.removeAttribute('aria-current');
   }
   if(id==='consultant-personal')void openPersonal();
   const wasOpen=!backdrop.hidden;
   openMenu(false);
   if(wasOpen)menu.focus();
  }

  function panel(button,target,open) {
   target.hidden=!open;
   button.setAttribute('aria-expanded',String(open));
  }

  function renderAlerts(rows=alerts) {
   alerts=rows.filter(row=>row.at).slice(0,25);
   const unread=alerts.filter(row=>row.at>lastRead).length;
   badge.hidden=!unread;
   badge.textContent=String(unread);
   bell.setAttribute('aria-label',unread?'Notificações de matrícula · '+unread+' novas':'Notificações de matrícula');
   mark.hidden=!unread;
   list.replaceChildren();
   if(!alerts.length)list.append(create('p','Nenhuma matrícula indicada ainda.'));
   for(const row of alerts){
    const item=create('div','');item.className='consultant-alert-item';
    const stamp=new Date(row.at);
    item.append(create('strong','Nova matrícula · '+row.name));
    if(Number.isFinite(+stamp))item.append(create('time',dateFormat.format(stamp)));
    list.append(item);
   }
  }

  async function refreshAlerts() {
   if(refreshing||document.hidden)return;
   refreshing=true;
   try{
    const {rows}=await operation('alerts');
    renderAlerts(rows);
   }catch{
    // Keep the last successful list while the network recovers.
   }finally{refreshing=false;}
  }

  sidebar.hidden=menu.hidden=bell.hidden=account.hidden=false;
  document.body.classList.add('consultant-dashboard-open');
  $('consultant-account-name').textContent=name;
  renderPhoto();
  renderAlerts();
  menu.onclick=()=>openMenu(backdrop.hidden);
  backdrop.onclick=()=>{openMenu(false);menu.focus();};
  tabs.forEach(tab=>{tab.onclick=()=>select(tab.dataset.consultantSection);});
  bell.onclick=()=>{
   panel(account,accountMenu,false);
   panel(bell,notice,notice.hidden);
   if(!notice.hidden)void refreshAlerts();
  };
  account.onclick=()=>{
   panel(bell,notice,false);
   panel(account,accountMenu,accountMenu.hidden);
  };
  document.addEventListener('click',event=>{
   if(!bell.contains(event.target)&&!notice.contains(event.target))panel(bell,notice,false);
   if(!account.contains(event.target)&&!accountMenu.contains(event.target))panel(account,accountMenu,false);
  });
  document.addEventListener('keydown',event=>{
   if(event.key!=='Escape')return;
   if(!backdrop.hidden){openMenu(false);menu.focus();}
   if(!notice.hidden){panel(bell,notice,false);bell.focus();}
   if(!accountMenu.hidden){panel(account,accountMenu,false);account.focus();}
  });

  edit.hidden=false;
  mark.onclick=()=>{
   lastRead=alerts[0]?.at||lastRead;
   try{localStorage.setItem(storageKey,lastRead);}catch{}
   renderAlerts();
  };
  document.addEventListener('visibilitychange',refreshAlerts);
  setInterval(refreshAlerts,60000);
  if(!preview){
   $('se7-matriz-push-toggle').hidden=false;
   void offerNotifications(uid,()=>panel(bell,notice,true));
   window.addEventListener('se7:matriz-push-open',event=>{
    if(event.detail.category!=='consultant-enrollment')return;
    select('consultant-indications');
    panel(bell,notice,true);
    void refreshAlerts();
   });
   window.dispatchEvent(new Event('se7:account-updated'));
  }

  const dialog=$('consultant-photo-dialog'),form=$('consultant-photo-form');
  const file=form.querySelector('input'),save=form.querySelector('button[type=submit]');
  const remove=$('consultant-photo-remove'),message=$('consultant-photo-status'),image=$('consultant-photo-preview');
  let draft='',reading=false;
  function renderDraft(){
   image.hidden=!draft;
   if(draft)image.src=draft;
   else image.removeAttribute('src');
  }
  edit.onclick=()=>{
   if(reading||save.disabled)return;
   draft=currentPhoto;file.value='';message.textContent='';
   renderDraft();
   panel(account,accountMenu,false);
   dialog.showModal();
  };
  file.onchange=async()=>{
   if(!file.files[0])return;
   reading=save.disabled=remove.disabled=true;
   try{draft=await photoFrom(file.files[0]);message.textContent='';renderDraft();}
   catch(error){message.textContent=error.message;}
   finally{reading=save.disabled=remove.disabled=false;}
  };
  remove.onclick=()=>{draft='';file.value='';renderDraft();};
  form.onsubmit=async event=>{
   event.preventDefault();
   if(reading||save.disabled)return;
   save.disabled=file.disabled=remove.disabled=true;
   try{
    const result=await operation('photo-save',{photo:draft});
    currentPhoto=result.photo;
    renderPhoto();
    $('consultant-dashboard-status').textContent='Foto do perfil atualizada.';
    dialog.close();
   }catch(error){message.textContent=error.message;}
   finally{save.disabled=file.disabled=remove.disabled=false;}
  };
  return renderAlerts;
 }
 window.SE7ConsultantShell={start};
})();
