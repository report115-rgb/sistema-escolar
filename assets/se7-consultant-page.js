const firebaseConfig = {
            apiKey: "AIzaSyBeJ-fqzwiQt0PZEKQ6e8zAPSuh7WRuaHo",
            authDomain: "sistema-escolar-nuvem.firebaseapp.com",
            projectId: "sistema-escolar-nuvem",
            storageBucket: "sistema-escolar-nuvem.firebasestorage.app",
            messagingSenderId: "343442411308",
            appId: "1:343442411308:web:e4500b862fa29b6b326689"
        };
        firebase.initializeApp(firebaseConfig);
(async()=>{
 const $=id=>document.getElementById(id),status=$('consultant-login-status'),link=$('consultant-login-link');
 function enrollment(consultantId=''){
  const entry=$('consultant-enrollment-url');
  const dialog=$('consultant-enrollment-dialog'),frame=$('consultant-enrollment-frame');
  let saved=false;
  entry.onclick=event=>{
   event.preventDefault();
   saved=false;
   const query=new URLSearchParams({matricula:'consultor'});
   if(consultantId)query.set('consultor',consultantId);
   frame.src='/app-aluno.html?'+query;
   dialog.showModal();
  };
  window.addEventListener('message',event=>{
   if(event.origin===location.origin&&event.source===frame.contentWindow&&
      event.data?.type==='se7-consultant-enrollment-saved'&&dialog.open)saved=true;
  });
  dialog.addEventListener('close',()=>{
   frame.src='about:blank';
   if(saved)$('consultant-refresh').click();
  });
 }

 function passwordRecovery(email,forConsultant=false){
  const button=$('consultant-change-password');
  button.hidden=!email;
  button.onclick=async()=>{
   if(button.disabled)return;
   if(forConsultant&&!confirm('Enviar o link de troca de senha ao e-mail do consultor?'))return;
   button.disabled=true;
   try{
    await SE7.recover(email);
    status.textContent='Enviamos um link para alterar a senha no e-mail cadastrado.';
   }catch(error){status.textContent=error.message;}finally{button.disabled=false;}
  };
 }

 async function restoreSession(){
  await SE7.ready();
  const auth=firebase.auth(),user=auth.currentUser;
  if(!user)return null;
  let delay=1000;
  while(auth.currentUser?.uid===user.uid){
   try{
    const session=await SE7.api('session');
    return auth.currentUser?.uid===user.uid?session:null;
   }catch(error){
    const temporary=error.name==='TypeError'||error.name==='TimeoutError'||
     ['auth/network-request-failed','auth/internal-error','auth/too-many-requests'].includes(error.code)||
     [408,425,429].includes(error.httpStatus)||error.httpStatus>=500;
    if(!temporary)throw error;
    status.textContent='Reconectando ao painel do consultor…';
    await new Promise(resolve=>setTimeout(resolve,delay));
    delay=Math.min(delay*2,10000);
   }
  }
  return null;
 }

 try{
  const session=await restoreSession();
  if(!session){status.textContent='Entre no Sistema SE7 para acessar o painel.';link.hidden=false;return;}
  const {role,profile}=session;
  const preview=new URLSearchParams(location.search).get('visualizar');
  if(preview&&role!=='master')throw Error('Visualização exclusiva do Master.');
  if(['master','consultor','financeiro'].includes(role)){
   // Preserve a sessão Firebase se o navegador descartar a aba do painel.
   await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL).catch(()=>{});
  }
  if(preview){
   const back=$('consultant-back-master');back.hidden=false;
   back.onclick=()=>{
    const path=sessionStorage.getItem('se7_consultant_return');
    sessionStorage.removeItem('se7_consultant_return');
    location.replace(path==='/matriz-se7-index.html'?path:'/index.html');
   };
   const operation=(name,data={})=>SE7.api('eja-consultant-preview',{...data,consultantId:preview,operation:name});
   const getDashboard=()=>operation('dashboard');
   const first=await getDashboard();
   $('consultant-title').textContent='Painel do consultor · '+first.name;
   $('consultant-preview-status').hidden=false;
   const panel=$('consultant-dashboard');panel.hidden=false;
   status.textContent='';
   let initial=first;
   enrollment(preview);
   passwordRecovery(first.email,true);
   const onRows=SE7ConsultantShell.start({name:first.name,photo:first.photo,uid:preview,preview:true,operation});
   await SE7Consultants.dashboard(panel,{preview,onRows,operation,consultantName:first.name,load:()=>{
    if(!initial)return getDashboard();
    const result=initial;initial=null;return result;
   }});
   return;
  }
  const logout=$('consultant-logout');logout.hidden=false;
  logout.onclick=async()=>{await window.SE7MatrizPush?.disable().catch(()=>{});await firebase.auth().signOut();location.replace('/');};
  if(role==='consultor'){
   passwordRecovery(firebase.auth().currentUser?.email);
   const panel=$('consultant-dashboard');panel.hidden=false;
   $('consultant-title').textContent='Minhas indicações · '+profile.nome;
   status.textContent='';
   enrollment();
   const onRows=SE7ConsultantShell.start({name:profile.nome,photo:profile.photo,uid:profile.uid});
   await SE7Consultants.dashboard(panel,{onRows,consultantName:profile.nome});
  }else if(role==='financeiro'||role==='master'){
   const panel=$('consultant-management');panel.hidden=false;
   const toggle=$('consultant-account-toggle'),menu=$('consultant-account-menu');
   $('consultant-account-name').textContent=profile.nome||'Minha conta';
   toggle.hidden=false;toggle.onclick=()=>{menu.hidden=!menu.hidden;toggle.setAttribute('aria-expanded',String(!menu.hidden));};
   status.textContent='';await SE7Consultants.manage(panel,'financeiro');
  }else throw Error('Esta conta não tem acesso ao ambiente de consultores.');
 }catch(error){
  status.textContent=error.message;
  link.hidden=Boolean(firebase.auth().currentUser)&&error.httpStatus!==401&&
   !['auth/user-token-expired','auth/invalid-user-token','auth/user-disabled'].includes(error.code);
 }
})();
