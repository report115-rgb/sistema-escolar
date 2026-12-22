window.SE7={
 async api(action,data={},authenticated=true){
  const headers={'Content-Type':'application/json'};if(authenticated){await this.ready();const u=firebase.auth().currentUser;if(!u)throw new Error('Entre novamente.');headers.Authorization='Bearer '+await u.getIdToken();}
  const r=await fetch('/api/se7',{method:'POST',headers,body:JSON.stringify({action,...data}),...(['session','student-maintenance-status'].includes(action)?{signal:AbortSignal.timeout(action==='session'?12000:5000)}:{})});let body;try{body=await r.json();}catch{const error=new Error('O serviço do sistema não respondeu corretamente. Verifique a implantação na Vercel.');error.httpStatus=r.status;error.action=action;throw error;}if(!r.ok){const error=new Error(body.error||'Não foi possível concluir.');error.httpStatus=r.status;error.action=action;if(typeof body.code==='string'&&/^[A-Z0-9_-]{1,50}$/.test(body.code))error.code=body.code;if(error.code==='PORTAL_MAINTENANCE')error.maintenance=body.maintenance;throw error;}return body;
 },
 ready(){if(!this.readyPromise)this.readyPromise=new Promise(resolve=>{const cancel=firebase.auth().onAuthStateChanged(u=>{cancel();resolve(u);});});return this.readyPromise;},
 async retainMatrizMasterSession(auth,user,role){
  if(role!=='master'||auth.currentUser?.uid!==user.uid)return;
  try{await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);}
  catch(error){console.warn('SE7 Matriz: o navegador não permitiu salvar a sessão.',error.code||'storage');}
 },
 async staffLogin(email,password,{allowPartner=false,matriz=false,chooseProfile}={}){
  const auth=firebase.auth();
  await auth.setPersistence(firebase.auth.Auth.Persistence.SESSION);
  const {user}=await auth.signInWithEmailAndPassword(email,password);
  try{
   const d=await this.api('session');
   if(!['master','secretaria','professor','financeiro','totem','preceptor','consultor'].includes(d.role)&&!(allowPartner&&d.role==='parceiro'))throw new Error('Conta sem acesso administrativo.');
   if(chooseProfile&&['master','secretaria','professor','financeiro','preceptor'].includes(d.role)){
    const {available}=await this.api('eja-consultant-profile-options');
    if(available){
     const selected=await chooseProfile(d.role);
     if(!selected){await auth.signOut();return null;}
     if(selected==='consultor'){
      const {customToken}=await this.api('eja-consultant-profile-enter');
      await auth.signInWithCustomToken(customToken);
      const consultant=await this.api('session');
      if(consultant.role!=='consultor')throw new Error('Não foi possível abrir o perfil de consultor.');
      return consultant.profile;
     }
    }
   }
   await user.getIdToken(true);
   if(matriz)await this.retainMatrizMasterSession(auth,user,d.role);
   return d.role==='preceptor'?{...d.profile,perfil:'preceptor'}:d.profile;
  }catch(error){await auth.signOut();throw error;}
 },
 async studentLogin(cpf,password){const d=await this.api('student-login',{cpf,password},false);await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.SESSION);await firebase.auth().signInWithCustomToken(d.customToken);return (await this.api('session')).profile;},
 async restore(kind,{onRetry,onDenied}={}){
  await this.ready();
  const auth=firebase.auth(),user=auth.currentUser;
  if(!user)return null;
  let delay=1000;
  while(auth.currentUser?.uid===user.uid){
   try{
    const d=await this.api('session');
    if(auth.currentUser?.uid!==user.uid)return null;
    if(kind==='matriz'&&['consultor','preceptor','parceiro'].includes(d.role)){
     sessionStorage.removeItem('usuario_logado');
     location.replace('/app-'+d.role+'.html');
     return null;
    }
    if(kind==='aluno'?d.role!=='aluno':kind==='financeiro'?!['master','financeiro'].includes(d.role):!['master','secretaria','professor','financeiro'].includes(d.role))return null;
    // A API já verificou o token do Matriz. O SDK o renova quando necessário.
    if(kind==='matriz')await this.retainMatrizMasterSession(auth,user,d.role);
    else await user.getIdToken(true);
    if(auth.currentUser?.uid!==user.uid)return null;
    return d.profile;
   }catch(error){
    const retryable=error.name==='TypeError'||error.name==='TimeoutError'||
     ['auth/network-request-failed','auth/internal-error','auth/too-many-requests'].includes(error.code)||
     [408,425,429].includes(error.httpStatus)||error.httpStatus>=500;
    if(kind!=='matriz'||!retryable||auth.currentUser?.uid!==user.uid){onDenied?.(error);return null;}
    onRetry?.();
    await new Promise(resolve=>setTimeout(resolve,delay));
    delay=Math.min(delay*2,10000);
   }
  }
  return null;
 },
 async logout(){await window.SE7MatrizPush?.disable().catch(()=>{});await firebase.auth().signOut();['usuario_logado','app_financeiro_user','aluno_app_logado'].forEach(k=>sessionStorage.removeItem(k));location.reload();},
 async info(){return (await this.api('public-info',{},false)).institution;},
 async recover(email){if(!email)throw new Error('Informe seu e-mail.');firebase.auth().languageCode='pt-BR';await firebase.auth().sendPasswordResetEmail(email);}
};
