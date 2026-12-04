(() => {
 const $=id=>document.getElementById(id);
 const addressFields=['cep','street','number','district','city','state'];

 function start(operation,onSaved){
  const form=$('consultant-personal-form'),status=$('consultant-personal-status');
  const retry=$('consultant-personal-retry'),edit=$('consultant-personal-edit'),cancel=$('consultant-personal-cancel');
  const legacy=$('consultant-personal-legacy-address'),save=form.querySelector('button[type=submit]');
  const fieldsets=[...form.querySelectorAll('fieldset')];
  const field=name=>form.elements.namedItem(name);
  let profile,loading=false,saving=false;

  function display(){
   for(const name of ['name','email','cpf','birthDate','phone'])field(name).value=profile[name]||'';
   for(const name of addressFields)field(name).value=profile.addressDetails?.[name]||'';
   legacy.textContent=profile.addressDetails?'':profile.address||'';
   legacy.hidden=!legacy.textContent;
  }

  function editing(active){
   for(const fieldset of fieldsets)fieldset.disabled=!active;
   edit.hidden=active;
   save.hidden=cancel.hidden=!active;
  }

  async function open(){
   if(profile||loading)return;
   loading=true;
   retry.hidden=true;
   status.textContent='Carregando dados pessoais…';
   try{
    profile=await operation('personal-get');
    display();
    form.hidden=false;
    status.textContent='';
   }catch(error){
    status.textContent=error.message;
    retry.hidden=false;
   }finally{loading=false;}
  }

  retry.onclick=open;
  edit.onclick=()=>{
   editing(true);
   status.textContent='';
   field('name').focus();
  };
  cancel.onclick=()=>{
   if(saving)return;
   display();
   editing(false);
   status.textContent='';
  };
  form.onsubmit=async event=>{
   event.preventDefault();
   if(saving||save.hidden)return;
   const data={
    name:field('name').value,cpf:field('cpf').value,birthDate:field('birthDate').value,
    phone:field('phone').value,
    address:Object.fromEntries(addressFields.map(name=>[name,field(name).value]))
   };
   saving=save.disabled=cancel.disabled=true;
   for(const fieldset of fieldsets)fieldset.disabled=true;
   try{
    profile=await operation('personal-save',data);
    display();
    editing(false);
    onSaved(profile.name);
    status.textContent='Dados pessoais atualizados.';
   }catch(error){
    editing(true);
    status.textContent=error.message;
   }finally{saving=save.disabled=cancel.disabled=false;}
  };
  return open;
 }

 window.SE7ConsultantPersonal={start};
})();
