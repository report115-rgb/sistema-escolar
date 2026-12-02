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
 try{
  const {role,profile}=await SE7.api('session');
  const logout=$('consultant-logout');logout.hidden=false;
  logout.onclick=async()=>{await firebase.auth().signOut();location.replace('/');};
  if(role==='consultor'){
   const changePassword=$('consultant-change-password');changePassword.hidden=false;
   changePassword.onclick=async()=>{
    if(changePassword.disabled)return;
    changePassword.disabled=true;
    try{
     await SE7.recover(firebase.auth().currentUser?.email);
     status.textContent='Enviamos um link para alterar sua senha no e-mail cadastrado.';
    }catch(error){status.textContent=error.message;}finally{changePassword.disabled=false;}
   };
   const panel=$('consultant-dashboard');panel.hidden=false;
   $('consultant-title').textContent='Minhas indicações · '+profile.nome;
   status.textContent='';await SE7Consultants.dashboard(panel);
  }else if(role==='financeiro'||role==='master'){
   const panel=$('consultant-management');panel.hidden=false;
   status.textContent='';await SE7Consultants.manage(panel,'financeiro');
  }else throw Error('Esta conta não tem acesso ao ambiente de consultores.');
 }catch(error){status.textContent=error.message;link.hidden=false;}
})();
