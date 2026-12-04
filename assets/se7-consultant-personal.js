(() => {
 const $=id=>document.getElementById(id);
 const addressFields=[
  ['cep','CEP'],['street','Rua'],['number','Número'],
  ['district','Bairro'],['city','Cidade'],['state','Estado (UF)']
 ];
 const pixTypes={cpf:'CPF',cnpj:'CNPJ',email:'E-mail',phone:'Telefone',random:'Chave aleatória'};
 const element=(tag,text)=>{const node=document.createElement(tag);node.textContent=text;return node;};

 function start(operation,onSaved){
  const form=$('consultant-personal-form'),status=$('consultant-personal-status');
  const dialog=$('consultant-personal-dialog'),cards=$('consultant-personal-cards');
  const modalStatus=$('consultant-personal-edit-status');
  const retry=$('consultant-personal-retry'),edit=$('consultant-personal-edit'),cancel=$('consultant-personal-cancel');
  const legacy=$('consultant-personal-legacy-address'),save=form.querySelector('button[type=submit]');
  const fieldsets=[...form.querySelectorAll('fieldset')];
  const field=name=>form.elements.namedItem(name);
  let profile,loading=false,saving=false;

  function card(title,rows){
   const section=element('section','');
   section.className='consultant-personal-card';
   const details=element('dl','');
   for(const [label,value,wide] of rows){
    const item=element('div','');
    if(wide)item.className='consultant-personal-wide';
    item.append(element('dt',label),element('dd',value||'Não informado'));
    details.append(item);
   }
   section.append(element('h3',title),details);
   return section;
  }

  function display(){
   const cpf=profile.cpf?.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');
   const birth=profile.birthDate?.replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$3/$2/$1');
   const address=profile.addressDetails;
   const addressRows=address?[
    ['CEP',address.cep?.replace(/^(\d{5})(\d{3})$/,'$1-$2')],['Estado (UF)',address.state],
    ['Rua',address.street,true],['Número',address.number],['Bairro',address.district],
    ['Cidade',address.city,true]
   ]:[['Endereço cadastrado',profile.address,true]];
   cards.replaceChildren(
    card('Identificação e contato',[
     ['Nome completo',profile.name,true],['CPF',cpf],['Data de nascimento',birth],
     ['E-mail de acesso',profile.email,true],['Telefone / WhatsApp',profile.phone,true]
    ]),
    card('Endereço',addressRows),
    card('Chave Pix para pagamento de comissões',[
     ['Tipo de chave Pix',Object.hasOwn(pixTypes,profile.pixType)?pixTypes[profile.pixType]:''],
     ['Chave Pix',profile.pix,true]
    ])
   );
   edit.hidden=false;
  }

  async function open(){
   if(profile||loading)return;
   loading=true;
   retry.hidden=true;
   status.textContent='Carregando dados pessoais…';
   try{
    profile=await operation('personal-get');
    display();
    status.textContent='';
   }catch(error){
    status.textContent=error.message;
    retry.hidden=false;
   }finally{loading=false;}
  }

  retry.onclick=open;
  edit.onclick=()=>{
   for(const name of ['name','email','cpf','birthDate','phone','pix','pixType'])field(name).value=profile[name]||'';
   for(const [name] of addressFields)field(name).value=profile.addressDetails?.[name]||'';
   for(const name of ['cpf','birthDate','cep','street','number','city','state'])field(name).required=Boolean(field(name).value);
   legacy.textContent=profile.addressDetails?'':profile.address||'';
   legacy.hidden=!legacy.textContent;
   modalStatus.textContent='';
   dialog.showModal();
  };
  cancel.onclick=()=>{if(!saving)dialog.close();};
  dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
  form.onsubmit=async event=>{
   event.preventDefault();
   if(saving)return;
   const data={
    name:field('name').value,cpf:field('cpf').value,birthDate:field('birthDate').value,
    phone:field('phone').value,pix:field('pix').value,pixType:field('pixType').value,
    address:Object.fromEntries(addressFields.map(([name])=>[name,field(name).value]))
   };
   saving=save.disabled=cancel.disabled=true;
   for(const fieldset of fieldsets)fieldset.disabled=true;
   try{
    profile=await operation('personal-save',data);
    display();
    onSaved(profile.name);
    status.textContent='Dados pessoais atualizados.';
    dialog.close();
   }catch(error){
    modalStatus.textContent=error.message;
   }finally{
    saving=save.disabled=cancel.disabled=false;
    for(const fieldset of fieldsets)fieldset.disabled=false;
   }
  };
  return open;
 }

 window.SE7ConsultantPersonal={start};
})();
