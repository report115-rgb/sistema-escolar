(()=>{'use strict';const trigger=document.getElementById('se7-account-trigger'),menu=document.getElementById('se7-account-menu');if(!trigger||!menu)return;const el=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};const session=()=>{try{return JSON.parse(sessionStorage.getItem('usuario_logado'))||{};}catch{return {};}};
let transition=0;function animate(open,focus=false){const version=++transition;for(const a of menu.getAnimations())a.cancel();trigger.setAttribute('aria-expanded',String(open));if(open)menu.hidden=false;const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;const frames=open?[{opacity:0,transform:'translateY(-8px) scaleY(.94)'},{opacity:1,transform:'translateY(0) scaleY(1)'}]:[{opacity:1,transform:'translateY(0) scaleY(1)'},{opacity:0,transform:'translateY(-8px) scaleY(.94)'}];const a=menu.animate(frames,{duration:reduced?0:220,easing:'cubic-bezier(.2,.7,.2,1)'});a.finished.then(()=>{if(version!==transition)return;if(!open)menu.hidden=true;if(focus)trigger.focus();}).catch(()=>{});}function close(focus=false){if(trigger.getAttribute('aria-expanded')==='true')animate(false,focus);}
function draw(p=session()){if(typeof perfilVisualizadoMatriz!=='undefined'&&perfilVisualizadoMatriz)p=perfilVisualizadoMatriz;const who=document.getElementById('se7-account-identity');who.replaceChildren(el('strong',p.nome||'Minha conta'),el('small',p.perfil||''));trigger.replaceChildren();if(p.photo?.startsWith('data:image/jpeg;base64,')){const img=el('img');img.src=p.photo;img.alt='Foto do meu perfil';trigger.append(img);}else{const icon=el('i');icon.className='fa-solid fa-user';icon.setAttribute('aria-hidden','true');trigger.append(icon);}}
trigger.onclick=()=>{const open=trigger.getAttribute('aria-expanded')!=='true';animate(open);if(open)menu.querySelector('button')?.focus();};document.addEventListener('click',e=>{if(!e.composedPath().includes(trigger)&&!e.composedPath().includes(menu)&&!e.composedPath().includes(trigger.parentElement))close();});document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!menu.hidden){e.preventDefault();close(true);}if(!menu.hidden&&['ArrowDown','ArrowUp','Home','End'].includes(e.key)){const buttons=[...menu.querySelectorAll('button')].filter(b=>getComputedStyle(b).display!=='none'),i=buttons.indexOf(document.activeElement);e.preventDefault();buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowDown'?1:-1)+buttons.length)%buttons.length]?.focus();}});
function dialog(title,profileEditor=false){
 const d=el('dialog'),heading=el('h2',title),cancel=el('button',profileEditor?'×':'Fechar');
 d.className='se7-account-dialog';
 cancel.type='button';
 cancel.onclick=()=>d.close();
 if(profileEditor){
  d.classList.add('se7-profile-edit');
  heading.id='se7-profile-edit-title';
  d.setAttribute('aria-labelledby',heading.id);
  cancel.setAttribute('aria-label','Fechar cadastro');
  cancel.className='se7-profile-close';
  const header=el('header');
  header.append(heading,cancel);
  d.append(header);
 }else d.append(heading,cancel);
 d.addEventListener('close',()=>{d.remove();trigger.focus();});
 document.body.append(d);
 d.showModal();
 return d;
}
function input(form,label,type,value='',disabled=false){const l=el('label',label),i=el('input');i.type=type;i.value=value;i.disabled=disabled;l.append(i);form.append(l);return i;}
function busy(button,fn,message){return async e=>{e.preventDefault();if(button.disabled)return;const old=button.textContent;button.disabled=true;button.textContent='Aguarde…';message.textContent='';try{await fn();}catch(err){message.textContent=err.code?.startsWith('auth/')?'Não foi possível alterar a senha. Confira a senha atual ou entre novamente.':err.message;}finally{button.disabled=false;button.textContent=old;}};}
function profile(){
 const target=typeof perfilVisualizadoMatriz!=='undefined'?perfilVisualizadoMatriz:null;
 const targetId=target?.id,p=target||session();
 const d=dialog(target?'Editar cadastro do funcionário':'Editar meu cadastro',true),f=el('form');
 const fields=el('div');
 fields.className='se7-profile-fields';
 const name=input(fields,'Nome completo','text',p.nome||'');
 name.required=true;name.maxLength=100;name.autocomplete='name';
 const phone=input(fields,'Telefone / WhatsApp','tel',p.phone||'');
 phone.maxLength=30;phone.autocomplete='tel';
 input(fields,'E-mail de acesso','email',p.email||(!target?firebase.auth().currentUser?.email:'')||'',true);
 input(fields,'Perfil de acesso','text',p.perfil||'',true);

 let photo=p.photo||'',reading=false;
 const photoPanel=el('div'),avatar=el('div'),image=el('img'),placeholder=el('i'),photoControls=el('div');
 photoPanel.className='se7-profile-photo';
 avatar.className='se7-profile-avatar';
 image.alt='Prévia da foto do perfil';
 placeholder.className='fa-solid fa-user';
 placeholder.setAttribute('aria-hidden','true');
 avatar.append(image,placeholder);
 photoControls.className='se7-profile-photo-controls';
 const choose=el('label','Escolher foto'),file=el('input');
 choose.className='se7-profile-file';
 file.type='file';file.accept='image/jpeg,image/png,image/webp';
 choose.append(file);
 const remove=el('button','Remover');
 remove.type='button';remove.className='se7-profile-remove';
 remove.setAttribute('aria-label','Remover foto');
 photoControls.append(el('strong','Foto do perfil'),choose,remove);
 photoPanel.append(avatar,photoControls);

 function renderPhoto(){
  image.hidden=!photo;placeholder.hidden=Boolean(photo);
  remove.hidden=!photo;
  if(photo)image.src=photo;
  else image.removeAttribute('src');
 }
 remove.onclick=()=>{photo='';file.value='';renderPhoto();};
 renderPhoto();

 const msg=el('p'),footer=el('footer'),save=el('button','Salvar cadastro');
 msg.className='se7-profile-message';msg.setAttribute('role','status');
 save.type='submit';save.className='se7-profile-save';
 footer.append(msg,save);
 f.append(photoPanel,fields,footer);
 d.append(f);

 file.onchange=async()=>{
  const source=file.files[0];
  if(!source)return;
  reading=true;file.disabled=save.disabled=remove.disabled=true;msg.textContent='';
  try{
   if(source.size>8000000)throw Error('Escolha uma foto de até 8 MB.');
   const bitmap=await createImageBitmap(source);
   try{
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=160;
    const ctx=canvas.getContext('2d'),size=Math.min(bitmap.width,bitmap.height);
    ctx.fillStyle='#fff';ctx.fillRect(0,0,160,160);
    ctx.drawImage(bitmap,(bitmap.width-size)/2,(bitmap.height-size)/2,size,size,0,0,160,160);
    photo=canvas.toDataURL('image/jpeg',.85);
    renderPhoto();
   }finally{bitmap.close();}
  }catch(e){msg.textContent=e.message;}
  finally{file.value='';reading=false;file.disabled=save.disabled=remove.disabled=false;}
 };

 f.onsubmit=busy(save,async()=>{
  if(reading)throw Error('Aguarde a foto.');
  file.disabled=remove.disabled=true;
  try{
   const r=await SE7.api(targetId?'staff-profile-save':'profile-save',{...(targetId?{targetId}:{}),name:name.value,phone:phone.value,photo});
   if(targetId&&(!perfilVisualizadoMatriz||perfilVisualizadoMatriz.id!==targetId))throw Error('O perfil em uso mudou. Abra o cadastro novamente.');
   if(targetId)Object.assign(perfilVisualizadoMatriz,{nome:r.name,phone:r.phone,photo:r.photo});
   const current=targetId?perfilVisualizadoMatriz:session();
   sessionStorage.setItem('usuario_logado',JSON.stringify({...current,nome:r.name,phone:r.phone,photo:r.photo}));
   window.atualizarDisplayUsuarioLogado?.();draw();
   d.close();
   const done=dialog('Cadastro atualizado');
   done.append(el('p','Seus dados foram salvos com sucesso.'));
  }finally{file.disabled=remove.disabled=false;}
 },msg);
}
function password(){if(typeof perfilVisualizadoMatriz!=='undefined'&&perfilVisualizadoMatriz){alert('A troca de senha deve ser realizada pelo próprio funcionário em sua sessão.');return;}const d=dialog('Alterar minha senha'),f=el('form');d.append(f);const current=input(f,'Senha atual','password'),next=input(f,'Nova senha','password'),confirm=input(f,'Confirme a nova senha','password');current.autocomplete='current-password';for(const i of [next,confirm]){i.autocomplete='new-password';i.minLength=8;i.maxLength=128;}for(const i of [current,next,confirm])i.required=true;const msg=el('p');msg.setAttribute('role','status');const save=el('button','Alterar senha');save.type='submit';f.append(el('p','Use pelo menos 8 caracteres.'),msg,save);f.onsubmit=busy(save,async()=>{if(next.value!==confirm.value)throw Error('As senhas não conferem.');if(next.value===current.value)throw Error('Escolha uma senha diferente da atual.');const user=firebase.auth().currentUser;if(!user?.email)throw Error('Entre novamente para alterar sua senha.');await user.reauthenticateWithCredential(firebase.auth.EmailAuthProvider.credential(user.email,current.value));await user.updatePassword(next.value);await user.getIdToken(true);current.value=next.value=confirm.value='';void SE7.api('audit-event',{modulo:'Minha conta',acao:'Alterou a própria senha.'}).catch(()=>{});d.close();const done=dialog('Senha atualizada');done.append(el('p','Sua senha foi alterada com sucesso.'));},msg);}
for(const b of menu.querySelectorAll('[data-account-action]'))b.onclick=()=>({profile,password,theme:()=>toggleDarkMode(),logout:()=>fazerLogout()})[b.dataset.accountAction]();const original=SE7.api.bind(SE7);SE7.api=async(...args)=>{const r=await original(...args);if(args[0]==='session'&&r.profile)draw(r.profile);return r;};window.addEventListener('se7:account-updated',()=>draw());draw();})();
