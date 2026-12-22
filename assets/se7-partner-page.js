firebase.initializeApp({apiKey:"AIzaSyBeJ-fqzwiQt0PZEKQ6e8zAPSuh7WRuaHo",authDomain:"sistema-escolar-nuvem.firebaseapp.com",projectId:"sistema-escolar-nuvem",appId:"1:343442411308:web:e4500b862fa29b6b326689"});
const $=id=>document.getElementById(id), status=$('status'), api=(action,data)=>SE7.api('eja-partner-'+action,data), labels={trial:'Em experiência',active:'Ativo',expired:'Expirado',suspended:'Suspenso'};
function node(tag,text,cls){const n=document.createElement(tag);n.textContent=text;if(cls)n.className=cls;return n;}
async function run(fn){try{status.textContent='';await fn();}catch(e){status.textContent=e.message;}}
const money=c=>c==null?'—':(c/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const date=v=>v?new Date(v).toLocaleDateString('pt-BR'):'—';
function field(label,input){const l=node('label',label);l.append(input);return l;}
function input(type,value,attrs={}){const n=node('input','');n.type=type;n.value=value??'';for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);return n;}
function button(label,fn){const b=node('button',label);b.type='button';b.onclick=()=>run(async()=>{if(b.disabled)return;b.disabled=true;try{await fn();}finally{b.disabled=false;}});return b;}
async function history(id,target){const {rows}=await partnerApi('license-history',id?{id}:{});target.replaceChildren(node('h3','Histórico de licenças'));for(const r of rows)target.append(node('p',date(r.at)+' · '+r.plan+' · '+money(r.monthlyCents)+' · Vigência até '+date(r.licenseEndsAt)));if(!rows.length)target.append(node('p','Nenhuma renovação registrada.'));}
function planIcon(name){
 const icon=node('i','','fa-solid fa-'+name);
 icon.setAttribute('aria-hidden','true');
 return icon;
}
async function sharePartnerInvitation(){
 const {token}=await api('invite');
 const url=new URL('/app-parceiro.html',location.origin);
 url.hash='cadastro='+token;
 const dialog=node('dialog','','slot-dialog partner-share-dialog partner-invite-dialog');
 const title=node('h2','Enviar ficha de cadastro');title.id='partner-invite-title';
 dialog.setAttribute('aria-labelledby',title.id);
 const whatsapp=node('a','','partner-back');
 const logo=node('i','','fa-brands fa-whatsapp');logo.setAttribute('aria-hidden','true');
 whatsapp.append(logo,document.createTextNode('Enviar pelo WhatsApp'));
 whatsapp.href='https://wa.me/?text='+encodeURIComponent('Olá! Preencha a ficha da sua instituição para começar a demonstração de 7 dias do Parceiro EJA SE7: '+url.href);
 whatsapp.target='_blank';whatsapp.rel='noopener noreferrer';
 const actions=node('div','','partner-share-actions');
 const close=node('button','','partner-share-close');close.type='button';close.autofocus=true;
 close.setAttribute('aria-label','Fechar');close.append(planIcon('xmark'));close.onclick=()=>dialog.close();
 const header=node('div','','partner-share-header');header.append(planIcon('paper-plane'),title,close);
 actions.append(whatsapp);
 dialog.append(header,node('p','O convite pode ser usado uma vez. A demonstração começa quando o cadastro for concluído.'),actions);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);dialog.showModal();
}
const institutionFields=[
 ['companyName','Razão social / nome da empresa','text',160],['tradeName','Nome fantasia','text',120],
 ['taxId','CNPJ','text',18],['representative','Responsável legal','text',120],
 ['contactEmail','E-mail de contato','email',200],['phone','WhatsApp / telefone','tel',22],
 ['cep','CEP','text',9],['street','Rua / logradouro','text',160],['number','Número','text',20],
 ['complement','Complemento','text',100],['neighborhood','Bairro','text',100],
 ['city','Cidade','text',100],['state','UF','text',2]
];
function showPartnerRegistration(token){
 $('partner-loading').hidden=true;
 document.querySelector('main h1').textContent='Cadastro de instituição';
 const panel=node('section','','partner-registration');
 panel.append(node('p','Preencha os dados da sua instituição para iniciar a demonstração de 7 dias.'));
 const form=node('form','','partner-registration-form');
 const logoPreview=node('span','','partner-registration-avatar');showInstitutionLogo(logoPreview,'');
 const logoPicker=input('file','',{accept:'image/png,image/jpeg,image/webp'});
 const logoField=field('Logomarca da instituição',logoPicker);
 const logoBox=node('div','','partner-registration-logo');logoBox.append(logoPreview,logoField);
 form.append(logoBox);
 const fields=[...institutionFields,['email','E-mail de acesso (login)','email',200],['password','Crie uma senha','password',128],['confirmPassword','Confirme a senha','password',128]];
 const required=new Set(['companyName','taxId','representative','phone','city','state','email','password','confirmPassword']);
 const feedback=node('p','','partner-registration-feedback');feedback.setAttribute('role','status');
 logoPicker.onchange=async()=>{
  const selected=logoPicker.files[0];
  feedback.textContent='';
  if(!selected){showInstitutionLogo(logoPreview,'');return;}
  try{
   const logo=await encodeInstitutionLogo(selected);
   if(logoPicker.files[0]===selected)showInstitutionLogo(logoPreview,logo);
  }catch(error){
   if(logoPicker.files[0]!==selected)return;
   logoPicker.value='';showInstitutionLogo(logoPreview,'');feedback.textContent=error.message;
  }
 };
 for(const [key,label,type,maxlength] of fields){
  const control=input(type,'',{name:key,maxlength,...(required.has(key)?{required:''}:{}),...(type==='password'?{minlength:8,autocomplete:'new-password'}:{})});
  form.append(field(label,control));
 }
 const submit=node('button','Concluir cadastro');submit.type='submit';
 form.append(submit,feedback);
 form.onsubmit=async event=>{
  event.preventDefault();
  if(submit.disabled)return;
  const {email,password,confirmPassword,...profile}=Object.fromEntries(new FormData(form));
  if(password!==confirmPassword){feedback.textContent='As senhas precisam ser iguais.';return;}
  submit.disabled=true;feedback.textContent='Concluindo cadastro…';
  try{
   const file=logoPicker.files[0];
   const logo=file?await encodeInstitutionLogo(file):'';
   await SE7.api('partner-invitation-register',{token,email,password,profile,logo},false);
   window.history.replaceState(null,'',location.pathname);
   const enter=node('a','Ir para o login','partner-back');enter.href='/index.html';
   const success=node('h2','Parabéns! Seu cadastro foi concluído.');
   success.tabIndex=-1;
   panel.replaceChildren(success,
    node('p','A partir de agora, você tem acesso completo ao ambiente de demonstração por 7 dias. Depois desse prazo, escolha um plano para continuar.'),
    node('p','Você será direcionado à página de login da SE7. Entre com o e-mail e a senha cadastrados.'),
    enter);
   success.focus();
   setTimeout(()=>location.replace(enter.href),8000);
  }catch(error){feedback.textContent=error.message;}
  finally{submit.disabled=false;}
 };
 panel.append(form);document.querySelector('main').append(panel);
}
async function master(){
 const [{rows},{rows:plans}]=await Promise.all([api('list'),api('plans')]);window.partnerMasterData={rows,plans};refreshMasterOverview(rows,plans);
 let area=$('commercial-plans');if(!area){area=node('section','');area.id='commercial-plans';$('companies').before(area);}
 const includedByMode={both:4,modular:3,'prova-unica':2};
 function editor(p,dialog){
  const item=node('form','','plan-editor-form'),name=input('text',p.name,{maxlength:80}),price=input('number',p.monthlyCents==null?'':(p.monthlyCents/100).toFixed(2),{min:0,max:100000,step:0.01}),days=input('number',p.days||30,{min:1,max:366,step:1}),active=input('checkbox','');active.checked=p.active!==false;const mode=node('select','');for(const [v,t] of [['prova-unica','EJA Prova Única'],['modular','EJA Modular'],['both','EJA Completo']])mode.append(new Option(t,v));mode.value=p.mode||'both';const limit=input('number',p.studentLimit??'',{min:1,max:100000,step:1}),extra=input('number',p.extraCents==null?'':(p.extraCents/100).toFixed(2),{min:0.01,max:100000,step:0.01});
  const operatorPrice=input('number',p.operatorMonthlyCents?p.operatorMonthlyCents/100:'',{min:0.01,max:100000,step:0.01});
  item.noValidate=true;
  for(const field of [name,price,days,limit,extra])field.required=true;
  const operatorLimit=input('number',p.operatorLimit??includedByMode[mode.value],{min:0,max:100,step:1,required:''});
  mode.addEventListener('change',()=>{if(p.operatorLimit===undefined)operatorLimit.value=includedByMode[mode.value];});
  const studentAdmission=input('number',p.studentAdmissionCents?p.studentAdmissionCents/100:'',{min:.01,max:100000,step:.01});
  const operatorAdmission=input('number',p.operatorAdmissionCents?p.operatorAdmissionCents/100:'',{min:.01,max:100000,step:.01});
  const cents=field=>Math.round(Number(field.value)*100);
  const admission=node('div','','commercial-plan-addons');
  const example=node('p','','muted');
  function updateExample(){
   const student=cents(studentAdmission),operator=cents(operatorAdmission);
   const perMonth=value=>value?money(Math.round(value/2)):'a definir';
   example.textContent='Acréscimo previsto na fatura do dia 10: '+perMonth(student)+' por vaga e '+perMonth(operator)+' por usuário.';
  }
  studentAdmission.oninput=operatorAdmission.oninput=updateExample;
  updateExample();
  admission.append(node('h3','Adesão dos adicionais'),field('Taxa inicial por vaga extra (R$)',studentAdmission),
   field('Taxa inicial por usuário extra (R$)',operatorAdmission),example,
   node('p','Valores usados pelos parceiros com boleto consolidado ativo. Salvar as taxas não gera boleto.','muted'));
  const previous=node('details','','commercial-plan-addons');
  previous.append(node('summary','Valores do fluxo atual'),field('Compra de vaga extra (R$)',extra),
   field('Pix de 30 dias por usuário extra (R$)',operatorPrice));
  const feedback=node('p','','slot-message plan-editor-feedback');feedback.setAttribute('role','status');
  const controls=node('div','','plan-editor-actions');
  const cancel=node('button','Cancelar','partner-secondary');cancel.type='button';
  const save=node('button',p.id?'Salvar alterações':'Cadastrar plano');save.type='submit';
  cancel.onclick=()=>dialog.close();
  controls.append(cancel,save);
  item.append(field('Nome do plano',name),field('Mensalidade base (R$)',price),field('Vigência em dias',days),
   field('Modalidade',mode),field('Vagas de alunos incluídas',limit),field('Usuários incluídos, além do titular',operatorLimit),
   admission,previous,field('Disponível',active),feedback,controls);
  dialog.addEventListener('cancel',event=>{if(save.disabled)event.preventDefault();});
  item.onsubmit=async event=>{
   event.preventDefault();
   if(save.disabled)return;
   if(!extra.checkValidity()||!operatorPrice.checkValidity())previous.open=true;
   if(!name.value.trim()||!item.reportValidity()){
    feedback.textContent='Confira os campos do plano.';
    return;
   }
   save.disabled=cancel.disabled=true;
   feedback.textContent='';
   try{
    await api('plan-save',{...(p.id?{id:p.id}:{}),name:name.value,monthlyCents:cents(price),
     days:Number(days.value),mode:mode.value,studentLimit:Number(limit.value),extraCents:cents(extra),
     operatorMonthlyCents:cents(operatorPrice),active:active.checked,addonConfig:{
      operatorLimit:Number(operatorLimit.value),studentAdmissionCents:cents(studentAdmission),operatorAdmissionCents:cents(operatorAdmission)
     }});
    dialog.close();
    await master();
    status.textContent='Plano salvo.';
   }catch(error){
    (dialog.open?feedback:status).textContent=error.message;
   }finally{save.disabled=cancel.disabled=false;}
  };
  return item;
 }
 function openPlanEditor(p={}){
  const dialog=node('dialog','','slot-dialog commercial-plan-editor');
  dialog.setAttribute('aria-labelledby','commercial-plan-editor-title');
  const title=node('h2',p.id?'Editar plano':'Novo plano');title.id='commercial-plan-editor-title';
  dialog.append(title,editor(p,dialog));
  dialog.addEventListener('close',()=>dialog.remove(),{once:true});
  document.body.append(dialog);
  dialog.showModal();
 }
 const toolbar=node('div','','plan-catalog-toolbar');
 const create=button('Novo plano',async()=>openPlanEditor());
 create.prepend(planIcon('plus'));
 toolbar.append(create);
 const list=node('div','','plan-catalog-grid');
 for(const p of plans){
  const card=node('article','','plan-summary');
  const titleRow=node('div','','plan-summary-title');
  titleRow.append(planIcon('clipboard-list'),node('h2',p.name),
   node('span',p.active?'Disponível':'Indisponível','commercial-state'+(p.active?'':' is-active')));
  const priceRow=node('p','','plan-summary-price');
  priceRow.append(node('strong',money(p.monthlyCents)),node('span',' / '+p.days+' dias'));
  const limits=node('div','','plan-summary-limits');
  for(const [icon,text] of [['graduation-cap',(p.studentLimit??'—')+' vagas'],['users',(p.operatorLimit??includedByMode[p.mode]??0)+' usuários']]){
   const limit=node('span','');limit.append(planIcon(icon),document.createTextNode(text));limits.append(limit);
  }
  const edit=button('Editar plano',async()=>openPlanEditor(p));
  edit.className='partner-secondary';edit.prepend(planIcon('pen-to-square'));
  edit.setAttribute('aria-label','Editar plano '+p.name);
  card.append(titleRow,priceRow,limits,edit);list.append(card);
 }
 if(!plans.length)list.append(node('p','Nenhum plano cadastrado.','muted'));
 area.replaceChildren(toolbar,list);
 $('companies').replaceChildren(node('h2','Parceiros cadastrados'));
 for(const p of rows){
  const item=node('div','','item');item.append(node('strong',p.name),node('p',p.email+' · '+(labels[p.state]||p.state)+' · '+(p.plan||'Sem plano')+' · '+money(p.monthlyCents)+' · Vencimento: '+date(p.licenseEndsAt||p.trialEndsAt)));
  if(p.registrationSource==='invitation')item.append(node('p','Cadastro por ficha · '+date(p.createdAt),'muted'));
  const days=input('number',7,{min:1,max:90}),plan=node('select','');plan.setAttribute('aria-label','Plano comercial');plan.append(new Option('Selecione o plano',''));for(const x of plans.filter(x=>x.active))plan.append(new Option(x.name+' · '+money(x.monthlyCents)+' / '+x.days+' dias',x.id));if(p.requestedPlanId||p.planId)plan.value=p.requestedPlanId||p.planId;
  if(p.requestedPlanName)item.append(node('p','Plano escolhido pelo parceiro: '+p.requestedPlanName,'partner-preview'));
  if(!p.isDemo){
   const billing=node('div','','item');
   billing.append(node('p',p.commercialBillingEnabled?'Boleto consolidado ativo · próximo vencimento '+(p.commercialNextDue||'—'):'Boleto consolidado desativado'));
   if(p.commercialBillingIssue)billing.append(node('p','Emissão pendente de conferência: '+p.commercialBillingIssue,'muted'));
   billing.append(button(p.commercialBillingEnabled?'Pausar boleto automático':'Ativar boleto automático',async()=>{
    const enabling=!p.commercialBillingEnabled;
    if(!await confirmMaintenance({title:enabling?'Ativar boleto automático?':'Pausar boleto automático?',scope:p.name,
     description:enabling?'O sistema emitirá a mensalidade em boleto no dia 10 após o período já pago. Compras antigas não serão somadas.':'As próximas emissões automáticas serão pausadas.',
     action:enabling?'Ativar boleto':'Pausar'}))return;
    await api('monthly-toggle',{id:p.id,enabled:enabling});await master();
   }),button('Ver mensalidades',async()=>monthlyList(billing,p.id)));
   item.append(billing);
  }
  const details=node('div','');const controls=node('details','');controls.append(node('summary','Gerenciar parceiro'));item.append(controls);controls.append(field('Dias de experiência',days),button('Prorrogar teste',async()=>{if(!days.checkValidity())throw Error('Prazo inválido.');await api('state',{id:p.id,state:'trial',days:Number(days.value)});await master();}),field('Plano comercial',plan));
  let requestId;
  controls.append(button('Ativar / renovar licença',async()=>{if(!plan.value)throw Error('Selecione um plano.');if(!confirm('Confirmar a renovação da licença comercial?'))return;requestId=requestId||crypto.randomUUID();await api('license-renew',{id:p.id,planId:plan.value,requestId});requestId=null;await master();}),button('Suspender',async()=>{if(!confirm('Suspender este parceiro?'))return;await api('state',{id:p.id,state:'suspended'});await master();}),button('Histórico',()=>history(p.id,details)),details);
  if(p.isDemo){
   item.append(node('p',p.trialGatePreview?'Simulação de bloqueio ativa':'Cadastro demonstrativo · sem cobranças reais'),
    button(p.trialGatePreview?'Desativar simulação de bloqueio':'Ativar simulação de bloqueio',async()=>{
     await api('demo-trial-gate',{id:p.id,enabled:!p.trialGatePreview});await master();
    }),button('Excluir parceiro de teste',async()=>{
     if(!confirm('Excluir definitivamente o cadastro de teste?'))return;await api('demo-delete');await master();
    }));
  }
  item.append(button('Visualizar ambiente',async()=>{location.href='/app-parceiro.html?preview='+encodeURIComponent(p.id);}));$('companies').append(item);
 }
}
function slotDialog(p){
 const demo=demoProfile;let d=$('slot-dialog');if(d)d.remove();d=node('dialog','','slot-dialog');d.id='slot-dialog';d.setAttribute('aria-labelledby','slot-title');
 const title=node('h2',demo?'Simular ampliação de vagas':'Adquirir novas vagas');title.id='slot-title';
 const qty=input('number',10,{min:1,max:1000,step:1,required:''}),tax=input('text','',{maxlength:18,placeholder:'CPF ou CNPJ'}),result=node('div','','slot-result'),msg=node('p','','slot-message');msg.setAttribute('role','status');
 const summary=node('div','','slot-summary'),total=node('strong',''),capacity=node('strong',''),available=node('strong','');
 function line(label,value){const n=node('div','','slot-line');n.append(node('span',label),typeof value==='string'?node('strong',value):value);return n;}
 summary.append(line(p.commercialBillingEnabled?'Adesão por vaga':'Valor por vaga',money(p.extraCents)),line('Franquia atual',String(p.capacity??'—')),line('Nova franquia',capacity),line('Disponíveis após liberação',available));if(p.commercialBillingEnabled)summary.append(line('Acréscimo mensal por vaga',money(Math.round(p.extraCents/2))));const totalBox=node('div','','slot-total');totalBox.append(node('span','Valor total'),total);summary.append(totalBox);
 const quick=node('div','','slot-quick');for(const n of [5,10,20,50]){const b=node('button',String(n));b.type='button';b.onclick=()=>{qty.value=String(n);quote();};quick.append(b);}
 let requestId=null,busy=false,locked=false,completed=false;
 const cancel=node('button','Cancelar','partner-secondary');cancel.type='button';cancel.onclick=()=>{if(!busy)d.close();};
 const generate=node('button',demo?'Simular ampliação':'Gerar Pix');generate.type='button';
 function valid(){const n=Number(qty.value);return qty.value!==''&&Number.isSafeInteger(n)&&n>=1&&n<=1000&&Number.isSafeInteger(p.extraCents)&&p.extraCents>0&&Number.isSafeInteger(p.capacity)&&Number.isSafeInteger(p.used);}
 function quote(){const ok=valid(),n=Number(qty.value);total.textContent=ok?money(n*p.extraCents):'—';capacity.textContent=ok?String(p.capacity+n):'—';available.textContent=ok?String(Math.max(0,p.capacity+n-p.used)):'—';generate.disabled=busy||completed||!ok;for(const b of quick.children)b.setAttribute('aria-pressed',String(Number(b.textContent)===n));}
 function lock(){locked=true;qty.disabled=true;tax.disabled=true;for(const b of quick.children)b.disabled=true;}
 qty.oninput=quote;
 async function show(o){result.replaceChildren(node('p',o.state==='paid'?'Pagamento confirmado. Vagas liberadas.':o.state==='pending'?'Aguardando pagamento Pix.':'Cobrança em análise. Consulte a situação.'));if(o.state==='paid'){completed=true;generate.hidden=true;cancel.textContent='Fechar';await partner();return;}if(o.pix){const image=node('img','');image.alt='QR Code Pix';image.className='slot-qr';image.src='data:image/png;base64,'+o.pix.encodedImage;const code=input('text',o.pix.payload,{readonly:''});result.append(image,field('Pix Copia e Cola',code),button('Copiar Pix',()=>navigator.clipboard.writeText(code.value)));}result.append(button('Consultar pagamento',async()=>show(await api('slots-status',{requestId:o.id}))));}
 generate.onclick=async()=>{if(busy||completed||!valid())return;if(!demo&&!tax.value.trim()){msg.textContent='Informe o CPF ou CNPJ do pagador.';tax.focus();return;}busy=true;cancel.disabled=true;quote();msg.textContent=demo?'Simulando ampliação…':'Gerando cobrança…';try{requestId=requestId||crypto.randomUUID();lock();if(demo){await partnerApi('demo-expand',{quantity:Number(qty.value),requestId});completed=true;await partner();msg.textContent='Simulação concluída. Vagas liberadas sem cobrança real.';generate.hidden=true;cancel.textContent='Fechar';}else{await show(await api('slots-buy',{requestId,quantity:Number(qty.value),expectedUnitCents:p.extraCents,cpfCnpj:tax.value}));msg.textContent='';if(!completed)generate.hidden=true;}}catch(e){msg.textContent=e.message;generate.textContent=demo?'Tentar novamente':'Consultar / tentar novamente';}finally{busy=false;cancel.disabled=false;quote();}};
 d.addEventListener('cancel',e=>{if(busy)e.preventDefault();});d.addEventListener('click',e=>{if(e.target===d&&!busy){const rect=d.getBoundingClientRect();if(e.clientX<rect.left||e.clientX>rect.right||e.clientY<rect.top||e.clientY>rect.bottom)d.close();}});
 const actions=node('div','','slot-modal-actions');actions.append(cancel,generate);d.append(title,node('p',demo?'Ambiente de teste — nenhum pagamento será gerado.':'Escolha a quantidade de vagas adicionais para seu plano.','muted'),field('Quantidade de vagas',qty),quick,summary);if(!demo)d.append(field('CPF ou CNPJ do pagador',tax));d.append(msg,result,actions);document.body.append(d);quote();d.showModal();
}
async function slotHistory(target){const {rows}=await partnerApi('slots-history');target.replaceChildren(node('h3','Histórico de aquisição de vagas'));for(const r of rows){const item=node('div','','item');item.append(node('p',date(r.createdAt)+' · '+r.quantity+' vagas · '+money(r.amountCents)+' · '+({paid:'Pago',pending:'Pendente',review:'Em análise',sending:'Em emissão',reserved:'Reservado'}[r.state]||r.state)));if(!previewPartnerId&&r.state!=='paid')item.append(button('Consultar pagamento',async()=>{const o=await api('slots-status',{requestId:r.id});if(o.state==='paid'){await partner();return;}if(o.pix){const img=node('img','');img.alt='QR Code Pix';img.style.cssText='width:200px;max-width:100%';img.src='data:image/png;base64,'+o.pix.encodedImage;item.append(img,field('Pix Copia e Cola',input('text',o.pix.payload,{readonly:''})),button('Copiar Pix',()=>navigator.clipboard.writeText(o.pix.payload)));}else item.append(node('p','Em análise. Consulte novamente.'));}));target.append(item);}if(!rows.length)target.append(node('p','Nenhuma compra registrada.'));}
let previewPartnerId=null, demoProfile=false;
function partnerApi(action,data={}){return api(action,previewPartnerId?{...data,previewPartnerId}:data);}
async function institutionPanel(target){
 const {profile:p}=await partnerApi('profile-get');target.replaceChildren(institutionLogoSettings(),node('h2','Dados do parceiro'),node('p','Mantenha os dados cadastrais da empresa atualizados. O e-mail de acesso é exibido apenas para consulta.','muted'));
 const form=node('form','','partner-settings-form'),inputs={};
 const readOnly=!!previewPartnerId&&!demoProfile;
 for(const [key,label,type,maxlength] of institutionFields){const n=input(type,p[key]||'',{maxlength});n.disabled=readOnly;n.name=key;if(key==='companyName')n.required=true;if(key==='state')n.maxLength=2;inputs[key]=n;const f=field(label,n);if(['companyName','tradeName','street'].includes(key))f.classList.add('wide');form.append(f);}
 const login=input('email',p.loginEmail,{readonly:''});const loginField=field('E-mail de acesso (login)',login);loginField.classList.add('wide');form.append(loginField);
 const msg=node('p','','wide');msg.setAttribute('role','status');if(!readOnly){const save=node('button','Salvar configurações');save.type='submit';save.className='wide';form.append(save);form.onsubmit=e=>{e.preventDefault();run(async()=>{save.disabled=true;try{await partnerApi('profile-save',{profile:Object.fromEntries(Object.entries(inputs).map(([k,v])=>[k,v.value]))});msg.textContent='Dados salvos com sucesso.';}finally{save.disabled=false;}});};}else msg.textContent='Visualização administrativa somente para consulta.';form.append(msg);target.append(form);
}
async function financialPanel(target){
 const {pricing:p,allowed}=await partnerApi('pricing-get');target.replaceChildren(node('h2','Configuração financeira'),node('p','Defina os valores cobrados dos seus alunos. Não altera a mensalidade da plataforma nem o valor das vagas adicionais.','muted'));
 const readOnly=!!previewPartnerId&&!demoProfile,form=node('form','','partner-settings-form'),sections={};
 function block(title){const box=node('section','','wide pricing-section');box.append(node('h3',title));form.append(box);return box;}
 function checkbox(box,label,value){const n=input('checkbox','');n.checked=value===true;n.disabled=readOnly;box.append(field(label,n));return n;}
 function numeric(box,label,value,min=0.01,max=100000,step=.01){const n=input('number',value??'',{min,max,step});n.disabled=readOnly;box.append(field(label,n));return n;}
 function cents(n){return Math.round(Number(n.value)*100);}
 function enabledBy(box,toggle){for(const n of box.querySelectorAll('input'))if(n!==toggle)n.disabled=readOnly||!toggle.checked;}
 if(allowed.single){const box=block('EJA Prova Única'),v=p.single||{},enabled=checkbox(box,'Disponibilizar modalidade',v.enabled),cash=numeric(box,'Valor à vista (R$)',v.cashCents==null?'':v.cashCents/100),install=checkbox(box,'Permitir parcelamento',v.installmentsEnabled),count=numeric(box,'Número de parcelas',v.installments||2,2,12,1),price=numeric(box,'Valor de cada parcela (R$)',v.installmentCents==null?'':v.installmentCents/100),card=numeric(box,'Valor total no cartão (R$)',v.cardCents==null?'':v.cardCents/100),sum=node('p','','muted');box.append(sum);function sync(){enabledBy(box,enabled);count.disabled=price.disabled=readOnly||!enabled.checked||!install.checked;sum.textContent=install.checked?'Total parcelado: '+money(Number(count.value)*cents(price)):'';}box.addEventListener('input',sync);sync();sections.single=()=>({enabled:enabled.checked,cashCents:cents(cash),installmentsEnabled:install.checked,installments:Number(count.value),installmentCents:cents(price),cardCents:card.value===''?null:cents(card)});}
 if(allowed.modular){sections.modular={};for(const n of [3,6,9]){const v=p.modular?.[n]||{},box=block('EJA Modular — '+n+' meses'),enabled=checkbox(box,'Disponibilizar duração',v.enabled),monthly=numeric(box,'Mensalidade (R$)',v.monthlyCents==null?'':v.monthlyCents/100),cashEnabled=checkbox(box,'Oferecer pagamento integral à vista',v.cashEnabled),cash=numeric(box,'Valor integral à vista (R$)',v.cashCents==null?'':v.cashCents/100),card=numeric(box,'Valor total no cartão (R$)',v.cardCents==null?'':v.cardCents/100),sum=node('p','','muted');box.append(sum);function sync(){enabledBy(box,enabled);cash.disabled=readOnly||!enabled.checked||!cashEnabled.checked;sum.textContent='Total em '+n+' mensalidades: '+money(n*cents(monthly));}box.addEventListener('input',sync);sync();sections.modular[n]=()=>({enabled:enabled.checked,monthlyCents:cents(monthly),cashEnabled:cashEnabled.checked,cashCents:cents(cash),cardCents:card.value===''?null:cents(card)});}}
 const msg=node('p','','wide');msg.setAttribute('role','status');if(!readOnly){const save=node('button','Salvar valores');save.type='submit';save.className='wide';form.append(save);form.onsubmit=e=>{e.preventDefault();run(async()=>{save.disabled=true;try{const pricing={};if(sections.single)pricing.single=sections.single();if(sections.modular)pricing.modular=Object.fromEntries(Object.entries(sections.modular).map(([k,fn])=>[k,fn()]));await partnerApi('pricing-save',{pricing});msg.textContent='Valores salvos com sucesso.';}catch(e){msg.textContent=e.message;}finally{save.disabled=false;}});};}else msg.textContent='Somente consulta.';form.append(msg);target.append(form);
}
function asaasGuide(){const d=node('dialog','','slot-dialog');d.setAttribute('aria-label','Passo a passo Asaas');d.append(node('h2','Como conectar sua conta Asaas'));const ol=node('ol','');for(const step of ['Crie uma conta no Asaas em nome da sua instituição ou entre na conta existente.','Conclua o cadastro e envie os documentos solicitados pelo Asaas. Aguarde a aprovação.','No site do Asaas, entre como administrador e acesse Integrações → Chaves de API.','Crie uma chave de produção exclusiva para o SE7. Copie a chave quando ela for exibida.','Volte a esta tela. Confira o CNPJ cadastrado em Instituição, cole a chave e clique em Validar conta.','A validação confirma a titularidade e a situação cadastral. Acompanhe o status da conexão nesta aba.'])ol.append(node('li',step));d.append(ol,node('p','Nunca envie sua chave por WhatsApp ou e-mail. Utilize somente este campo seguro.','muted'),button('Fechar',async()=>d.close()));d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();}
async function asaasPanel(target){
 const state=await partnerApi('asaas-get');
 const heading=node('h2','Integração Asaas','settings-heading');
 const icon=(name)=>{
  const item=node('i','','fa-solid '+name);
  item.setAttribute('aria-hidden','true');
  return item;
 };
 heading.prepend(icon('fa-link'));
 const description=node('p','Conecte a conta Asaas da sua instituição para receber os pagamentos dos alunos.','muted');
 const labels={
  not_connected:'Conta não conectada',
  pending_approval:'Aguardando aprovação no Asaas',
  validated:'Conta validada',
  validating:'Validação em andamento',
  webhook_configured:state.receivingEnabled?'Recebimentos habilitados':'Conta validada e webhook configurado',
  demo_validated:'Conexão demonstrativa validada'
 };
 const enabled=state.receivingEnabled||state.state==='demo_validated';
 const badge=node('p','','asaas-status'+(enabled?' asaas-status-ready':''));
 badge.append(icon(enabled?'fa-circle-check':'fa-circle-info'),node('span',labels[state.state]||'Consulte a situação da conta'));
 const card=node('div','','asaas-connection');
 const form=node('form','','asaas-form');
 const readOnly=state.demonstration||!!previewPartnerId;
 const secret=input('password','',{autocomplete:'off',maxlength:512,placeholder:readOnly?'Campo indisponível nesta visualização':'Cole a chave de produção'});
 secret.disabled=readOnly;
 secret.required=!readOnly;
 form.append(field('Chave de API do Asaas',secret));
 const msg=node('p','','slot-message');
 msg.setAttribute('role','status');
 if(state.demonstration){
  form.append(node('p','Use a simulação para visualizar a conexão.','muted'),
   button('Simular conexão',async()=>{await partnerApi('asaas-simulate');await asaasPanel(target);}));
 }else if(previewPartnerId){
  form.append(node('p','Visualização Master somente para consulta.','muted'));
 }else{
  const connect=node('button','Validar conta');
  connect.type='submit';
  form.append(connect);
  form.onsubmit=event=>{
   event.preventDefault();
   if(connect.disabled||!form.reportValidity())return;
   run(async()=>{
    connect.disabled=true;
    msg.textContent='';
    try{
     await partnerApi('asaas-connect',{apiKey:secret.value.trim()});
     await asaasPanel(target);
    }catch(error){msg.textContent=error.message;}
    finally{secret.value='';connect.disabled=false;}
   });
  };
  if(state.state!=='not_connected')form.append(button('Consultar situação',async()=>{
   await partnerApi('asaas-refresh');
   await asaasPanel(target);
  }));
 }
 form.append(msg);
 const actions=node('div','','asaas-help-actions');
 const signup=node('a','','partner-back');
 signup.href='https://www.asaas.com/r/VGUG3HOO';
 signup.target='_blank';
 signup.rel='noopener noreferrer';
 signup.append(icon('fa-arrow-up-right-from-square'),node('span','Abrir conta Asaas'));
 const guide=button('',async()=>asaasGuide());
 guide.className='partner-back';
 guide.append(icon('fa-circle-question'),node('span','Passo a passo'));
 actions.append(signup,guide);
 card.append(form,actions);
 target.replaceChildren(heading,description,badge,card);
 if(state.webhookConfigured)target.append(node('p',state.webhookVerified?'Webhook confirmado pelo Asaas.':'Webhook configurado, aguardando o primeiro evento.','muted asaas-webhook'));
}
async function settingsPanel(target){
 const tabs=node('div','','partner-tabs settings-tabs');
 tabs.setAttribute('role','group');
 tabs.setAttribute('aria-label','Seções de configurações');
 const body=node('div','','settings-content');
 const entries=[
  {label:'Instituição',icon:'fa-building',render:institutionPanel},
  {label:'Financeiro',icon:'fa-wallet',render:financialPanel},
  {label:'Asaas',icon:'fa-link',render:asaasPanel}
 ];
 const iconFor=entry=>{
  const icon=node('i','','fa-solid '+entry.icon);
  icon.setAttribute('aria-hidden','true');
  return icon;
 };
 const buttons=entries.map(entry=>{
  const tab=node('button','');
  tab.type='button';
  tab.append(iconFor(entry),node('span',entry.label));
  tab.onclick=()=>run(()=>select(entry));
  tabs.append(tab);
  return tab;
 });
 target.replaceChildren(tabs,body);
 let current;
 async function select(entry){
  current=entry;
  buttons.forEach((tab,i)=>{
   const active=entries[i]===entry;
   tab.classList.toggle('selected',active);
   tab.setAttribute('aria-pressed',String(active));
  });
  const panel=node('div','');
  body.replaceChildren(node('p','Carregando…','muted'));
  body.setAttribute('aria-busy','true');
  try{
   await entry.render(panel);
   if(current!==entry)return;
   const heading=panel.querySelector('h2');
   if(heading&&entry.render!==asaasPanel){
    heading.classList.add('settings-heading');
    heading.prepend(iconFor(entry));
   }
   body.replaceChildren(panel);
  }catch(error){
   if(current!==entry)return;
   body.replaceChildren(node('p','Toque na aba para tentar novamente.','muted'));
   throw error;
  }finally{
   if(current===entry)body.removeAttribute('aria-busy');
  }
 }
 await select(entries[0]);
}
function quotaVisual(target,p){
 const header=node('div','','quota-heading');header.append(node('h3','Franquia de matrículas'),node('span',p.plan||'Sem plano contratado','quota-plan'));target.append(header);
 const stats=node('div','','quota-stats');for(const [label,value,cls] of [['Contratadas',p.capacity,''],['Utilizadas',p.used,''],['Disponíveis',p.remaining,'remaining']]){const item=node('div','',cls);item.append(node('span',label),node('strong',String(value??'—')));stats.append(item);}target.append(stats);
 const percent=p.capacity?Math.min(100,Math.max(0,Math.round(p.used/p.capacity*100))):0;const track=node('div','','quota-track');track.setAttribute('role','progressbar');track.setAttribute('aria-label','Franquia utilizada');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(percent));const fill=node('div','','quota-fill');fill.style.width=percent+'%';fill.dataset.level=percent>=100?'full':percent>=80?'warning':'normal';track.append(fill);target.append(track);const foot=node('div','','quota-foot');foot.append(node('span',percent+'% da franquia utilizada'),node('span',money(p.extraCents)+' / vaga extra'));target.append(foot);
}
let trialProfile=false,trialTimer;
function trialNotice(p){
 clearInterval(trialTimer);
 let panel=$('partner-trial-notice');
 if(!panel){
  panel=node('section','','partner-trial-notice');panel.id='partner-trial-notice';
  $('partner-quota').before(panel);
 }
 const deadline=p.trialEndsAt||(p.isDemo?p.licenseEndsAt:null);
 panel.hidden=p.isDemo?p.state==='suspended':!deadline||!['trial','expired'].includes(p.state);
 if(panel.hidden)return;
 const title=node('h2',p.state==='expired'?'Demonstração encerrada':'Demonstração do plano Completo');
 const text=node('p','');
 const heading=node('div','','trial-notice-heading');
 const clock=node('i','','fa-solid fa-clock');clock.setAttribute('aria-hidden','true');
 heading.append(clock,title);
 panel.replaceChildren(heading,text);
 if(p.state==='expired'){
  text.textContent=p.isDemo?'A vigência do cadastro de teste terminou.':'Escolha seu plano comercial para continuar.';
  if(!p.isDemo&&!previewPartnerId&&!operationalPartner)panel.append(button('Escolher plano',async()=>document.querySelector('button[data-tab="partner-plan"]')?.click()));
  return;
 }
 const end=Date.parse(deadline),offset=p.serverNow?Date.now()-p.serverNow:0;
 if(!Number.isFinite(end)){text.textContent='Cadastro demonstrativo sem prazo definido.';return;}
 const counters=node('div','','trial-countdown');
 counters.setAttribute('role','group');
 counters.setAttribute('aria-label','Tempo restante da demonstração');
 const values=['Dias','Horas','Minutos','Segundos'].map(label=>{
  const block=node('div','','trial-countdown-unit');
  const value=node('strong','');
  block.append(value,node('span',label));
  counters.append(block);
  return value;
 });
 const until=node('p','Encerra em '+maintenanceDate.format(new Date(end))+' · horário de Brasília','trial-notice-deadline');
 panel.append(counters,until);
 text.hidden=true;
 const update=()=>{
  const remaining=end-Date.now()+offset;
  if(remaining<=0){
   clearInterval(trialTimer);
   counters.hidden=true;
   until.hidden=true;
   text.hidden=false;
   text.textContent='O prazo da demonstração terminou.';
   title.textContent='Demonstração encerrada';
   if(!p.isDemo)void run(partner);
   return;
  }
  const seconds=Math.ceil(remaining/1000);
  [Math.floor(seconds/86400),Math.floor(seconds%86400/3600),Math.floor(seconds%3600/60),seconds%60].forEach((n,i)=>{
   const value=String(n).padStart(2,'0');
   if(values[i].textContent!==value)values[i].textContent=value;
  });
 };
 trialTimer=setInterval(update,1000);
 update();
}
async function chooseTrialPlan(target,p,onSelected){
 const {rows}=await partnerApi('trial-plans');
 target.replaceChildren(node('h3',p.isDemo?'Simulação da escolha do plano':'Escolha seu plano comercial'));
 if(!rows.length){target.append(node('p','Nenhum plano disponível no momento.','muted'));return;}
 const grid=node('div','','plan-catalog-grid');
 const feedback=node('p',p.requestedPlanName?'Plano escolhido: '+p.requestedPlanName+'.':'','muted');
 feedback.setAttribute('role','status');
 const buttons=[];
 for(const plan of rows){
  const card=node('article','','plan-summary');
  const title=node('div','','plan-summary-title');
  title.append(planIcon('clipboard-list'),node('h2',plan.name));
  const price=node('p','','plan-summary-price');
  price.append(node('strong',money(plan.monthlyCents)),node('span',' / '+plan.days+' dias'));
  const limits=node('div','','plan-summary-limits');
  const included=plan.operatorLimit??({both:4,modular:3,'prova-unica':2})[plan.mode]??0;
  for(const [icon,label] of [['graduation-cap',plan.studentLimit+' vagas'],['users',included+' usuários']]){
   const limit=node('span','');limit.append(planIcon(icon),document.createTextNode(label));limits.append(limit);
  }
  const select=button('Escolher plano',async()=>{
   buttons.forEach(entry=>{entry.button.disabled=true;});
   try{
    if(!p.isDemo)await partnerApi('trial-plan-request',{planId:plan.id});
    p.requestedPlanId=plan.id;
    p.requestedPlanName=plan.name;
    feedback.textContent=(p.isDemo?'Escolha simulada: ':'Plano escolhido: ')+plan.name+'.';
    mark();
    if(onSelected)await onSelected();
   }catch(error){feedback.textContent=error.message;}
   finally{buttons.forEach(entry=>{entry.button.disabled=false;});}
  });
  select.setAttribute('aria-label','Escolher '+plan.name);
  buttons.push({id:plan.id,button:select,card});
  card.append(title,price,limits,select);grid.append(card);
 }
 function mark(){
  for(const {id,button,card} of buttons){
   const chosen=id===p.requestedPlanId;
   card.classList.toggle('chosen',chosen);
   button.textContent=chosen?'Plano escolhido':'Escolher plano';
   button.setAttribute('aria-pressed',String(chosen));
  }
 }
 mark();
 target.append(grid,feedback);
}
async function showTrialGate(profile,simulate=false){
 const existing=$('partner-trial-gate');
 if(existing){
  if(!existing.open&&!existing.dataset.reopening)existing.showModal();
  return;
 }
 const dialog=node('dialog','','slot-dialog');dialog.id='partner-trial-gate';
 dialog.setAttribute('aria-labelledby','partner-trial-gate-title');
 const dismiss=event=>{
  event.preventDefault();
  if(dialog.open)dialog.close();
 };
 dialog.addEventListener('cancel',dismiss);
 dialog.addEventListener('keydown',event=>{
  if(event.key==='Escape')dismiss(event);
 });
 dialog.addEventListener('close',()=>{
  if(!dialog.isConnected||dialog.dataset.reopening)return;
  dialog.dataset.reopening='true';
  setTimeout(()=>{
   delete dialog.dataset.reopening;
   if(dialog.isConnected&&!dialog.open&&!document.querySelector('.partner-maintenance-screen[open]'))dialog.showModal();
  },2000);
 });
 const title=node('h2','Escolha um plano para continuar');
 title.id='partner-trial-gate-title';
 const intro=node('p','Seu período de demonstração terminou.');
 const warning=node('p','Se a escolha do plano e o pagamento não forem concluídos em até sete dias após o fim da demonstração, todos os seus alunos terão o acesso bloqueado.','partner-preview');
 const deadline=!simulate&&profile.deadline?node('p','Prazo: '+maintenanceDate.format(new Date(profile.deadline))+' (horário de Brasília).','muted'):null;
 const choice=node('div','','partner-plan-choice');
 const invoice=node('div','','partner-plan-billing');
 invoice.hidden=true;
 const exit=button(previewPartnerId?'Voltar à gestão':'Sair',async()=>{
  if(previewPartnerId){location.href='/app-parceiro.html';return;}
  await firebase.auth().signOut();location.reload();
 });
 exit.className='partner-secondary';
 dialog.append(title,intro,warning,...(deadline?[deadline]:[]),choice,invoice,exit);
 if(simulate)intro.textContent='Simulação da tela exibida ao terminar a demonstração.';
 document.body.append(dialog);dialog.showModal();
 const prepareInvoice=async()=>{
  invoice.hidden=false;
  const tax=input('text','',{inputmode:'numeric',maxlength:18,placeholder:'CNPJ da instituição'});
  const body=node('div','');
  const refresh=button('Gerar ou consultar boleto',async()=>{
   const row=simulate?{state:'issued',amountCents:0}:await partnerApi('monthly-first',{emit:true,taxId:tax.value});
   draw(row);
  });
  function draw(row){
   body.replaceChildren();
   if(!row.state)return;
   body.append(node('p',simulate?'Exemplo de boleto emitido. Simulação sem cobrança.':
    money(row.amountCents)+' · '+(row.due?.split('-').reverse().join('/')||'')+' · '+(row.state==='paid'?'Pago':row.url?'Boleto disponível':'Aguardando emissão')));
   if(row.url){const a=node('a','Abrir boleto','partner-back');a.href=row.url;a.target='_blank';a.rel='noopener noreferrer';body.append(a);}
   if(row.state==='paid'&&!simulate)location.reload();
  }
  invoice.replaceChildren(node('h3','Primeira mensalidade'),...(!profile.hasTaxId&&!simulate?[field('CNPJ da instituição',tax)]:[]),refresh,body);
  if(!simulate)draw(await partnerApi('monthly-first'));
 };
 const load=async()=>{
  choice.replaceChildren(node('p','Carregando planos…','muted'));
  try{await chooseTrialPlan(choice,{...profile,isDemo:simulate},prepareInvoice);}
  catch(error){choice.replaceChildren(node('p',error.message),button('Tentar novamente',load));}
 };
 await load();
 if(profile.requestedPlanId&&!simulate)await prepareInvoice();
}
function renderPartnerPlan(info,p){
 const details=node('div','');
 const trial=p.state==='trial';
 const ended=p.state==='expired'&&!!p.trialEndsAt;
 info.replaceChildren(node('h2','Meu plano'),node('p',trial?(p.plan+' · demonstração'):(p.plan||'Sem plano comercial')+(p.monthlyCents==null?'':' · '+money(p.monthlyCents))),button('Histórico de licenças',()=>history(null,details)),details);
 if(operationalPartner)return;
 if(p.isDemo){
  const billing=node('section','','partner-plan-billing');billing.id='partner-invoice-section';
  const example=node('div','','item');
  example.append(node('strong','Exemplo de mensalidade'),node('p',p.plan+' · '+money(p.monthlyCents)),node('p','Em uma licença ativa, o boleto emitido aparece aqui com vencimento, situação e a opção de abrir para pagar.','muted'));
  billing.append(node('h3','Boletos da mensalidade'),node('p','Demonstração sem emissão de boletos reais.','muted'),example);
  example.append(button('Visualizar exemplo',async()=>{
   const dialog=node('dialog','','slot-dialog');
   dialog.setAttribute('aria-label','Exemplo de boleto');
   dialog.append(node('h2','Exemplo de boleto mensal'),node('p',p.plan+' · '+money(p.monthlyCents)),node('p','Vencimento ilustrativo: dia 10'),node('p','Situação simulada: emitido. Nenhum boleto foi gerado.'),button('Fechar',async()=>dialog.close()));
   dialog.addEventListener('close',()=>dialog.remove(),{once:true});
   document.body.append(dialog);dialog.showModal();
  }));
  info.append(billing);
  return;
 }
 if(previewPartnerId)return;
 if(ended){
  const choice=node('div','','partner-plan-choice');
  info.append(button('Escolher plano',()=>chooseTrialPlan(choice,p)),choice);
 }
 const billing=node('section','','partner-plan-billing');billing.id='partner-invoice-section';
 billing.append(node('h3','Boletos da mensalidade'),node('p',trial?'A cobrança da licença começa após a contratação do plano.':p.commercialNextDue?'Próximo vencimento previsto: '+p.commercialNextDue.split('-').reverse().join('/')+'.':'Consulte as mensalidades emitidas pela SE7.','muted'));
 if(!trial)billing.append(button('Consultar boletos',()=>monthlyList(billing)));
 info.append(billing);
}

let operationalPartner=false,partnerStaffAvailable=false;
async function partner(dashboard){const {profile:p,rows,rowsMayBeLimited=false}=dashboard||await partnerApi('dashboard');institutionLogo=p.institutionLogo||'';partnerInstitutionName=p.institutionName||p.name||'';operationalPartner=p.isOperator===true;partnerStaffAvailable=!previewPartnerId&&!p.isDemo&&['trial','active'].includes(p.state)&&!operationalPartner;demoProfile=p.isDemo===true;trialProfile=p.state==='trial';$('welcome').textContent='Bem-vindo(a), '+p.name;$('license').textContent=(labels[p.state]||p.state)+(p.state==='trial'?' até '+date(p.trialEndsAt):p.licenseEndsAt?' · Vigência até '+date(p.licenseEndsAt):'');let info=$('partner-plan');if(!info){info=node('section','');info.id='partner-plan';$('license').after(info);}renderPartnerPlan(info,p);$('demo').hidden=p.state!=='trial'&&!demoProfile;$('real').hidden=!['active','trial'].includes(p.state);$('partner-enroll').disabled=!demoProfile&&(!!previewPartnerId||p.remaining===0);$('partner-share').disabled=!demoProfile&&(p.remaining===0||!!previewPartnerId);$('enrollment-note').textContent=trialProfile?'Use dados fictícios para simular matrículas da Prova Única e do EJA Modular.':demoProfile?'Modo de teste: explore a ficha e o link. Nenhum cadastro real ou cobrança será criado.':p.remaining===0?'Limite atingido. Adquira novas vagas para matricular.':'Matrículas vinculadas exclusivamente à sua empresa. Os recebimentos reais dependem da ativação financeira.';if(demoProfile){$('demo').querySelector('p').textContent='Ambiente demonstrativo: matrículas fictícias, sem cobranças reais.';for(const id of ['single','modular'])$(id).disabled=p.remaining===0;}let quotaBox=$('partner-quota');if(!quotaBox){quotaBox=node('section','');quotaBox.id='partner-quota';$('metrics').before(quotaBox);}trialNotice(p);quotaBox.hidden=!['active','trial'].includes(p.state);quotaBox.replaceChildren();quotaVisual(quotaBox,p);if(p.remaining===0)quotaBox.append(node('p','Limite atingido. Novas matrículas bloqueadas.','quota-alert full'));else if(p.capacity&&p.used/p.capacity>=.8)quotaBox.append(node('p','Atenção: você está próximo do limite contratado.','quota-alert warning'));if(p.state==='active'&&p.extraCents>0&&!operationalPartner){const h=node('div','');const purchase=button(demoProfile?'Simular ampliação de vagas':'Adquirir novas vagas',async()=>slotDialog(p));if(previewPartnerId&&!demoProfile){purchase.disabled=true;purchase.title='Operação financeira indisponível na visualização Master';}const actions=node('div','','quota-actions');actions.append(purchase,button('Histórico de compras',()=>slotHistory(h)));quotaBox.append(actions,h);}$('link').value=location.origin+'/app-aluno.html?matricula=eja&parceiro='+encodeURIComponent(p.id)+(demoProfile||trialProfile?'&demonstracao=1':'');$('metrics').replaceChildren();const real=p.state==='active'&&!demoProfile;
 const indicators=real?[['Matrículas registradas',rows.length],['Pagamentos confirmados',rows.filter(r=>r.progress?.paymentConfirmed).length],['Acessos acadêmicos liberados',rows.filter(r=>r.progress?.accessReleased).length],['Pagamentos com liberação pendente',rows.filter(r=>r.progress?.awaitingRelease).length],['Vagas restantes',p.remaining??'Sem limite cadastrado']]:[['Matrículas exibidas',rows.length],['Alunos ativos',rows.filter(r=>r.status==='Ativo').length],['Prova Única',rows.filter(r=>r.mode==='prova-unica').length],['Modular',rows.filter(r=>r.mode==='modular').length],['Concluídos',rows.filter(r=>r.status==='Concluído').length]];
 for(const [label,val] of indicators){const m=node('div',label,'metric');m.append(node('strong',String(val)));$('metrics').append(m);}if(real){
  const distribution=node('details');
  distribution.append(node('summary','Distribuição das matrículas'));
  const counts=[['Alunos ativos',rows.filter(r=>r.status==='Ativo').length],['Prova Única',rows.filter(r=>r.mode==='prova-unica').length],['Modular',rows.filter(r=>r.mode==='modular').length],['Concluídos',rows.filter(r=>r.status==='Concluído').length]];
  for(const [label,value] of counts)distribution.append(node('p',label+' · '+value));
  $('metrics').append(distribution);
 }
 if(real&&rowsMayBeLimited)$('metrics').append(node('p','Indicadores acadêmicos e financeiros das 500 matrículas exibidas.','muted'));partnerBell?.({profile:p,rows});partnerDashboard={profile:p,rows,rowsMayBeLimited};renderPartnerStudents(rows,p);}
let partnerDashboard,partnerBell;
function renderPartnerStudents(rows,profile,selectedId){
 const host=$('students');
 const filters=node('div','','student-list-filters');
 const search=input('search','',{placeholder:'Buscar por nome'});
 const mode=node('select',''),state=node('select','');
 mode.append(new Option('Todas as modalidades',''));
 for(const value of ['prova-unica','modular']){
  if(rows.some(row=>row.mode===value))mode.append(new Option(value==='modular'?'EJA Modular':'Prova Única',value));
 }
 state.append(new Option('Todas as situações',''));
 for(const value of [...new Set(rows.map(row=>row.status).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'pt-BR')))state.append(new Option(value,value));
 const phase=node('select','');
 phase.append(new Option('Todos os acompanhamentos',''),new Option('Aguardando pagamento','awaiting'),
  new Option('Pagamento confirmado · liberação pendente','pending'),new Option('Acesso liberado','released'));
 filters.append(field('Buscar aluno',search),field('Modalidade',mode),field('Situação',state));
 if(rows.some(row=>row.progress))filters.append(field('Acompanhamento',phase));
 const count=node('p','','student-list-count');count.setAttribute('role','status');
 const list=node('ul','','student-list');
 const pages=node('div','','student-list-pages');
 let page=0;
 const pageSize=15;
 let selectedButton;
 const sorted=[...rows].sort((a,b)=>a.name.localeCompare(b.name,'pt-BR',{numeric:true}));
 const selectedIndex=selectedId?sorted.findIndex(row=>row.id===selectedId):-1;
 if(selectedIndex>=0)page=Math.floor(selectedIndex/pageSize);
 const normalize=value=>value.normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function draw(){
  const query=normalize(search.value.trim());
  const filtered=sorted.filter(row=>normalize(row.name).includes(query)&&(!mode.value||row.mode===mode.value)&&(!state.value||row.status===state.value)&&(!phase.value||
   (phase.value==='awaiting'&&row.progress?.paymentPending)||
   (phase.value==='pending'&&row.progress?.awaitingRelease)||(phase.value==='released'&&row.progress?.accessReleased)));
  const start=page*pageSize;
  const visible=filtered.slice(start,start+pageSize);
  count.textContent=filtered.length===rows.length?rows.length+(rows.length===1?' aluno':' alunos'):filtered.length+' de '+rows.length+' alunos';
  list.replaceChildren();pages.replaceChildren();
  if(!visible.length)list.append(node('li',rows.length?'Nenhum aluno encontrado com esses filtros.':'Nenhum aluno para exibir.','student-list-empty'));
  for(const r of visible){
   const item=node('li','','student-list-item');
   const line=node('div','','student-list-row');
   const identity=node('div','','student-list-identity');
   identity.append(node('strong',r.name||'Nome não informado'),node('span',r.mode==='prova-unica'?'Prova Única':r.mode==='modular'?'EJA Modular':r.courseName||'EJA'));
   const badge=node('span',r.status||'Sem situação','student-list-badge');
   if(['Ativo','Ativa'].includes(r.status))badge.classList.add('is-active');
   if(['Concluído','Concluída'].includes(r.status))badge.classList.add('is-complete');
   const enrollment=node('span',r.enrollmentDate?date(r.enrollmentDate.slice(0,10)+'T12:00:00'):'—','student-list-date');
   enrollment.setAttribute('aria-label','Matrícula: '+enrollment.textContent);
   line.append(identity,badge,enrollment);
   if(r.progress){
    const text=r.progress.accessReleased?'Acesso liberado':r.progress.awaitingRelease?'Liberação pendente':r.progress.paymentConfirmed?'Pagamento confirmado':r.progress.paymentPending?'Aguardando pagamento':'Pagamento sem registro';
    identity.append(node('span',text));
   }
   if(['active','trial'].includes(profile.state)){
    const open=button('Detalhes',async()=>{
     const existing=item.querySelector('.detail');
     if(existing){existing.remove();open.setAttribute('aria-expanded','false');return;}
     const d=await partnerApi('student',{id:r.id});const detail=node('div','','item');detail.append(node('p','Financeiro: '+(d.paymentState||'Não informado')),node('p','Avaliação: '+(d.examState||'Não iniciada')),node('p','Nota: '+(d.grade??'—')),node('p','Agendamento: '+(d.examDate||'—')));if(!demoProfile&&!trialProfile&&!previewPartnerId&&!operationalPartner){const finance=node('div','','item');finance.append(node('h3','Cobranças da instituição'));const {rows:charges}=await partnerApi('charges-list',{studentId:r.id});if(!charges.length)finance.append(node('p','Nenhuma cobrança individual registrada.','muted'));for(const c of charges){const line=node('div','','item');line.append(node('p','Parcela '+c.term+' · '+money(c.amountCents)+' · '+c.dueDate+' · '+c.state));if(c.invoiceUrl){const a=node('a','Abrir cobrança');a.href=c.invoiceUrl;a.target='_blank';a.rel='noopener noreferrer';line.append(a);}if(c.state!=='reserved')line.append(button('Consultar pagamento',async()=>{await partnerApi('charges-sync',{studentId:r.id,chargeId:c.id});await partner();}));finance.append(line);}detail.append(finance);}for(const s of d.subjects)detail.append(node('p',s.subjectId+' · '+s.status+' · '+(s.grade??'—')));item.querySelector('.detail')?.remove();detail.classList.add('detail');item.append(detail);
     open.setAttribute('aria-expanded','true');
    });
    open.className='partner-secondary';
    open.setAttribute('aria-label','Detalhes de '+(r.name||'aluno'));
    open.setAttribute('aria-expanded','false');
    line.append(open);
    if(r.id===selectedId)selectedButton=open;
   }
   item.prepend(line);list.append(item);
  }
  if(filtered.length>pageSize){
   const prev=button('Anterior',async()=>{page--;draw();(pages.querySelector('button:not(:disabled)')||search).focus();});
   const next=button('Próxima',async()=>{page++;draw();(pages.querySelector('button:not(:disabled)')||search).focus();});
   prev.disabled=page===0;next.disabled=start+pageSize>=filtered.length;
   pages.append(prev,node('span',(start+1)+'–'+(start+visible.length)+' de '+filtered.length),next);
  }
 }
 phase.addEventListener('change',()=>reset());
 function reset(){page=0;draw();}
 search.addEventListener('input',reset);mode.addEventListener('change',reset);state.addEventListener('change',reset);
 host.replaceChildren(filters,count,list,pages);draw();
 if(selectedButton){selectedButton.focus();selectedButton.scrollIntoView({block:'center'});selectedButton.click();}
}
let institutionLogo='',partnerInstitutionName='',masterBell;
function showInstitutionLogo(target,logo){
 target.replaceChildren();
 if(logo){
  const image=node('img','');image.src=logo;image.alt='Logomarca da instituição';
  target.append(image);
 }else{
  const icon=node('i','','fa-solid fa-user');icon.setAttribute('aria-hidden','true');target.append(icon);
 }
}
async function encodeInstitutionLogo(file){
 if(!file||!['image/png','image/jpeg','image/webp'].includes(file.type)||file.size>5000000)
  throw Error('Escolha uma imagem PNG, JPG ou WebP de até 5 MB.');
 const bitmap=await createImageBitmap(file);
 try{
  const canvas=document.createElement('canvas');
  const ratio=Math.min(1,160/Math.max(bitmap.width,bitmap.height));
  canvas.width=Math.max(1,Math.round(bitmap.width*ratio));
  canvas.height=Math.max(1,Math.round(bitmap.height*ratio));
  canvas.getContext('2d').drawImage(bitmap,0,0,canvas.width,canvas.height);
  for(const quality of [.86,.65,.45,.25]){
   const encoded=canvas.toDataURL('image/webp',quality);
   if(encoded.startsWith('data:image/webp;base64,')&&encoded.length<=10000)return encoded;
  }
  throw Error('A imagem é muito detalhada. Escolha uma versão menor da logomarca.');
 }finally{bitmap.close();}
}
function institutionLogoSettings(){
 const card=node('section','','institution-logo-settings');
 const preview=node('div','','commercial-logo-preview');
 showInstitutionLogo(preview,institutionLogo);
 const row=node('div','','institution-logo-row');
 row.append(preview);
 card.append(node('h3','Logomarca da instituição'),row);
 if(previewPartnerId&&!demoProfile){
  card.append(node('p','O titular pode trocar a logomarca no painel da instituição.','muted'));
  return card;
 }
 const picker=input('file','',{accept:'image/png,image/jpeg,image/webp'});
 picker.hidden=true;
 const feedback=node('p','','slot-message');
 feedback.setAttribute('role','status');
 const select=node('button',institutionLogo?'Trocar logo':'Adicionar logo');
 select.type='button';select.onclick=()=>picker.click();
 const remove=node('button','Remover','partner-secondary');
 remove.type='button';remove.hidden=!institutionLogo;
 async function persist(operation){
  select.disabled=remove.disabled=true;
  feedback.textContent='Salvando…';
  try{
   const result=await partnerApi('brand-save',{logo:await operation()});
   institutionLogo=result.logo;
   const avatar=$('partner-header-avatar');
   if(avatar)showInstitutionLogo(avatar,institutionLogo);
   showInstitutionLogo(preview,institutionLogo);
   select.textContent=institutionLogo?'Trocar logo':'Adicionar logo';
   remove.hidden=!institutionLogo;
   feedback.textContent=institutionLogo?'Logomarca salva.':'Logomarca removida.';
  }catch(error){feedback.textContent=error.message;}
  finally{picker.value='';select.disabled=remove.disabled=false;}
 }
 picker.onchange=()=>{const file=picker.files[0];if(file)void persist(()=>encodeInstitutionLogo(file));};
 remove.onclick=()=>void persist(()=> '');
 const actions=node('div','','institution-logo-actions');
 actions.append(select,remove);
 row.append(actions);
 card.append(picker,feedback);
 return card;
}
function mountMaintenanceBell(header,openMaintenance){
 const wrap=node('div','','partner-account');
 const bell=node('button','','consultant-icon-button commercial-bell');
 bell.type='button';bell.setAttribute('aria-label','Avisos de manutenção');
 bell.setAttribute('aria-expanded','false');bell.setAttribute('aria-controls','commercial-bell-panel');
 const icon=node('i','','fa-solid fa-bell');icon.setAttribute('aria-hidden','true');
 const count=node('span','','commercial-bell-count');count.hidden=true;
 bell.append(icon,count);
 const panel=node('div','','partner-account-menu commercial-bell-panel');
 panel.id='commercial-bell-panel';panel.hidden=true;
 const list=node('div','','commercial-bell-list');list.setAttribute('role','status');
 panel.append(node('strong','Avisos de manutenção'),list,button('Abrir manutenção',async()=>{
  close();
  openMaintenance();
 }));
 function close(){panel.hidden=true;bell.setAttribute('aria-expanded','false');}
 function render(rows){
  count.hidden=!rows.length;count.textContent=rows.length>99?'99+':String(rows.length);
  bell.setAttribute('aria-label','Avisos de manutenção'+(rows.length?' ('+rows.length+')':''));
  const partners=window.partnerMasterData.rows;
  list.replaceChildren(...(rows.length?rows.map(row=>node('p',
   (row.active?'Em andamento · ':'Agendada · ')+(row.scope==='all'?'Todos os parceiros':partners.find(p=>p.id===row.scope)?.name||row.scope)
  )):[node('p','Nenhuma manutenção programada.')]));
 }
 async function refresh(){
  try{render((await api('maintenance-list')).rows);}
  catch{list.replaceChildren(node('p','Não foi possível consultar os avisos.'));}
 }
 bell.onclick=()=>{
  if(!panel.hidden){close();return;}
  panel.hidden=false;bell.setAttribute('aria-expanded','true');void refresh();
 };
 document.addEventListener('click',e=>{if(!wrap.contains(e.target))close();});
 wrap.addEventListener('keydown',e=>{if(e.key==='Escape'&&!panel.hidden){close();bell.focus();}});
 wrap.append(bell,panel);header.insertBefore(wrap,header.lastElementChild);
 void refresh();
 return render;
}
function partnerNotifications({profile,rows}){
 const notices=[];
 const due=profile.commercialNextDue||(profile.isDemo?profile.licenseEndsAt?.slice(0,10):'');
 if(!profile.isOperator&&(!previewPartnerId||profile.isDemo)&&due&&/^\d{4}-\d{2}-\d{2}$/.test(due)){
  notices.push({key:'boleto:'+due,title:profile.isDemo?'Próximo vencimento · simulação':'Próximo vencimento',subtitle:due.split('-').reverse().join('/')});
 }
 const recent=rows.filter(row=>row.enrollmentDate).sort((a,b)=>(b.registeredAt||b.enrollmentDate).localeCompare(a.registeredAt||a.enrollmentDate)||
  b.id.localeCompare(a.id,'pt-BR',{numeric:true}));
 for(const row of recent.slice(0,12)){
  notices.push({key:'matricula:'+row.id,title:'Matrícula registrada',subtitle:row.name,studentId:row.id});
 }
 return notices;
}
function mountPartnerBell(header,select){
 const wrap=node('div','','partner-account');
 const bell=node('button','','consultant-icon-button commercial-bell');
 bell.type='button';bell.setAttribute('aria-controls','partner-notice-panel');bell.setAttribute('aria-expanded','false');
 const badge=node('span','','commercial-bell-count');
 bell.append(planIcon('bell'),badge);
 const panel=node('div','','partner-account-menu commercial-bell-panel');panel.id='partner-notice-panel';panel.hidden=true;
 const list=node('div','','commercial-bell-list');
 panel.append(node('strong','Notificações'),list);
 const key='se7-partner-notices:'+partnerDashboard.profile.id+':'+(previewPartnerId?'preview':firebase.auth().currentUser?.uid||'');
 let read=new Set(),data=partnerDashboard;
 try{read=new Set(JSON.parse(localStorage.getItem(key)||'[]'));}catch{}
 function close(){panel.hidden=true;bell.setAttribute('aria-expanded','false');}
 function render(next=data){
  data=next;
  const notices=partnerNotifications(data),unread=notices.filter(n=>!read.has(n.key)).length;
  badge.hidden=!unread;badge.textContent=String(unread);
  bell.setAttribute('aria-label','Notificações'+(unread?' ('+unread+' novas)':''));
  list.replaceChildren();
  if(!notices.length)list.append(node('p','Nenhuma notificação.'));
  for(const n of notices){
   const entry=button('',async()=>{
    close();
    read.add(n.key);
    try{localStorage.setItem(key,JSON.stringify([...read].slice(-100)));}catch{}
    render();
    if(n.studentId){
     select('students');renderPartnerStudents(data.rows,data.profile,n.studentId);return;
    }
    renderPartnerPlan($('partner-plan'),data.profile);
    select('partner-plan');
    const section=$('partner-invoice-section');
    if(!section)return;
    if(!data.profile.isDemo)await monthlyList(section);
    section.scrollIntoView({block:'start'});
   });
   entry.className='partner-notice-row'+(read.has(n.key)?'':' is-unread');
   entry.append(planIcon(n.studentId?'user-plus':'file-invoice'),node('span',''));
   entry.lastElementChild.append(node('strong',n.title),node('small',n.subtitle));
   list.append(entry);
  }
 }
 let refreshing;
 async function refresh(){
  if(!refreshing)refreshing=partnerApi('dashboard').then(render).finally(()=>{refreshing=null;});
  return refreshing;
 }
 bell.onclick=()=>{
  if(!panel.hidden){close();return;}
  panel.hidden=false;bell.setAttribute('aria-expanded','true');render();
  void refresh().catch(()=>{});
 };
 document.addEventListener('click',event=>{if(!wrap.contains(event.target))close();});
 wrap.addEventListener('keydown',event=>{if(event.key==='Escape'&&!panel.hidden){close();bell.focus();}});
 wrap.append(bell,panel);header.insertBefore(wrap,header.lastElementChild);render();
 setInterval(()=>{if(document.visibilityState==='visible'&&!$('partner').hidden)void refresh().catch(()=>{});},120000);
 return render;
}
function setupWorkspace(role){
 const isMaster=role==='master',header=document.querySelector('header'),main=document.querySelector('main'),host=isMaster?$('master'):$('partner');
 document.body.classList.add('partner-ready','consultant-page','consultant-dashboard-open');if(isMaster)document.body.classList.add('partner-master-nav');
 const shell=node('div','','consultant-workspace');document.body.insertBefore(shell,header);shell.append(header,main);
 header.className='consultant-topbar';main.classList.add('consultant-panel');
 const oldLogo=header.querySelector('img');oldLogo.remove();
 const icon=(name)=>{const el=node('i','','fa-solid fa-'+name);el.setAttribute('aria-hidden','true');return el;};
 const toggle=node('button','','consultant-icon-button');toggle.id='partner-menu-toggle';toggle.type='button';toggle.setAttribute('aria-label','Abrir menu');toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls','partner-sidebar');toggle.append(icon('bars'));header.prepend(toggle);
 header.insertBefore(node('strong',isMaster?'Bem-vindo ao Sistema SE7!':$('welcome').textContent),$('logout'));
 const sidebar=node('aside','','consultant-sidebar');sidebar.id='partner-sidebar';const symbol=node('img','');symbol.src='/assets/se7-brand-symbol.svg';symbol.alt='SE7';symbol.className='consultant-sidebar-icon';sidebar.append(symbol);
 const nav=node('nav','');nav.setAttribute('aria-label',isMaster?'Menu comercial Master':'Menu do parceiro');sidebar.append(nav);
 const brand=node('img','');brand.src='/assets/se7-brand-light.svg';brand.alt='SE7 Gestão Acadêmica';brand.className='consultant-sidebar-brand';
 const link=(href,label,ico)=>{const a=node('a','','partner-side-return');a.href=href;a.append(icon(ico),document.createTextNode(label));return a;};
 if(previewPartnerId)sidebar.append(link('/app-parceiro.html','Voltar aos parceiros','arrow-left'));
 if(isMaster||previewPartnerId)sidebar.append(link('/','Voltar à Matriz','house'));
 sidebar.append(brand);document.body.insertBefore(sidebar,shell);
 const backdrop=node('button','','consultant-menu-backdrop');backdrop.type='button';backdrop.setAttribute('aria-label','Fechar menu');backdrop.hidden=true;document.body.insertBefore(backdrop,shell);
 function menu(open){document.body.classList.toggle('consultant-nav-open',open);toggle.setAttribute('aria-expanded',String(open));backdrop.hidden=!open;}
 toggle.onclick=()=>menu(!document.body.classList.contains('consultant-nav-open'));backdrop.onclick=()=>menu(false);document.addEventListener('keydown',e=>{if(e.key==='Escape')menu(false);});
 const account=node('div','','partner-account'),avatar=node('button','','consultant-icon-button consultant-avatar');avatar.type='button';avatar.setAttribute('aria-label','Menu da conta');avatar.setAttribute('aria-expanded','false');avatar.id='partner-header-avatar';showInstitutionLogo(avatar,isMaster?'':institutionLogo);const accountMenu=node('div','','partner-account-menu');accountMenu.hidden=true;accountMenu.append(node('strong',isMaster||previewPartnerId?'Perfil Master':$('welcome').textContent.replace('Bem-vindo(a), ','')));
 if(previewPartnerId){const a=link('/app-parceiro.html','Voltar aos parceiros','arrow-left');accountMenu.append(a);}
 if(isMaster||previewPartnerId){accountMenu.append(link('/','Voltar à Matriz','house'));$('logout').hidden=true;}else{accountMenu.append($('logout'));}
 account.append(avatar,accountMenu);header.append(account);avatar.onclick=()=>{accountMenu.hidden=!accountMenu.hidden;avatar.setAttribute('aria-expanded',String(!accountMenu.hidden));};document.addEventListener('click',e=>{if(!account.contains(e.target)){accountMenu.hidden=true;avatar.setAttribute('aria-expanded','false');}});
 if(previewPartnerId){const banner=node('p',demoProfile?'Visualizando como Master · Ambiente de teste sem cobranças reais.':'Visualizando como Master · Somente consulta. Operações reais desativadas.','partner-preview');main.insertBefore(banner,host);if(!demoProfile)for(const id of ['single','modular'])$(id).disabled=true;}
 let groups=isMaster?[['overview','Visão geral','chart-pie'],['companies','Parceiros cadastrados','users'],['commercial-plans','Planos comerciais','clipboard-list'],['partner-maintenance','Manutenção programada','screwdriver-wrench']]:[['overview','Visão geral','chart-pie'],['students','Meus alunos','graduation-cap'],['partner-plan','Meu plano','clipboard-list'],['partner-settings','Configurações','gear']];
 if(operationalPartner)groups=groups.filter(([id])=>['overview','students'].includes(id));
 if(partnerStaffAvailable)groups.push(['partner-operators','Usuários e acessos','users']);
 const overview=node('div','','partner-content');overview.id='overview';const panels=new Map();
 if(isMaster){
 const company=$('companies'),wrapper=node('div','','partner-content');company.before(wrapper);wrapper.append(company);
 const metrics=node('div','','grid');metrics.id='master-metrics';
 const inviteAction=button('Enviar ficha de cadastro',sharePartnerInvitation);inviteAction.prepend(planIcon('paper-plane'));
 const actions=node('div','','master-invite-action');actions.append(inviteAction);
 overview.append(metrics,actions);host.prepend(overview);panels.set('companies',[wrapper]);
 const maintenance=node('section','','partner-content');maintenance.id='partner-maintenance';host.append(maintenance);
 masterBell=mountMaintenanceBell(header,()=>select('partner-maintenance'));
 }
 else{const heading=$('students').previousElementSibling;overview.append($('partner-trial-notice'),$('partner-quota'),$('real'),$('metrics'),$('demo'));const wrapper=node('div','','partner-content');host.insertBefore(overview,heading||$('students'));host.insertBefore(wrapper,heading||$('students'));if(heading?.tagName==='H2')heading.remove();wrapper.append($('students'));panels.set('students',[wrapper]);const settings=node('section','','partner-content');settings.id='partner-settings';settings.hidden=true;host.append(settings);const config=button('Configurações',async()=>{select('partner-settings');accountMenu.hidden=true;});if(!operationalPartner)accountMenu.prepend(config);else $('partner-plan').hidden=true;
 if(partnerStaffAvailable){
  const staff=node('section','','partner-content');staff.id='partner-operators';host.append(staff);
  accountMenu.prepend(button('Usuários e acessos',async()=>{select('partner-operators');accountMenu.hidden=true;avatar.setAttribute('aria-expanded','false');}));
 }
 }
 for(const [id,label,ico] of groups){const b=node('button','');b.type='button';b.dataset.tab=id;b.append(icon(ico),document.createTextNode(label));nav.append(b);}
 function select(id){for(const [key] of groups){for(const p of panels.get(key)||[$(key)])if(p)p.hidden=key!==id;}for(const b of nav.children){const active=b.dataset.tab===id;b.classList.toggle('selected',active);if(active)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');}main.querySelector('h1').textContent=groups.find(g=>g[0]===id)?.[1]||'Parceiros EJA';if(!isMaster){$('welcome').hidden=true;$('license').hidden=id!=='overview';}if(id==='partner-operators')run(()=>operatorsPanel($('partner-operators')));if(id==='partner-maintenance')run(()=>maintenancePanel($('partner-maintenance')));if(id==='partner-settings')run(()=>settingsPanel($('partner-settings')));menu(false);}
 if(!isMaster)partnerBell=mountPartnerBell(header,select);
 nav.onclick=e=>{const b=e.target.closest('button[data-tab]');if(b)select(b.dataset.tab);};select('overview');
}
const maintenanceDate=new Intl.DateTimeFormat('pt-BR',{
 timeZone:'America/Fortaleza',dateStyle:'short',timeStyle:'short'
});
function confirmMaintenance({title,description,scope,action}){
 return new Promise(resolve=>{
  const dialog=node('dialog','','partner-confirm');
  dialog.setAttribute('aria-labelledby','partner-confirm-title');
  dialog.setAttribute('aria-describedby','partner-confirm-description');
  const icon=node('i','','fa-solid fa-screwdriver-wrench partner-confirm-icon');
  icon.setAttribute('aria-hidden','true');
  const heading=node('h2',title);heading.id='partner-confirm-title';
  const detail=node('p',description,'muted');detail.id='partner-confirm-description';
  const form=node('form','','partner-confirm-actions');form.method='dialog';
  const cancel=node('button','Cancelar','partner-secondary');cancel.value='cancel';cancel.autofocus=true;
  const accept=node('button',action);accept.value='accept';
  form.append(cancel,accept);
  dialog.append(icon,heading,node('p',scope,'partner-confirm-scope'),detail,form);
  dialog.addEventListener('close',()=>{
   const accepted=dialog.returnValue==='accept';
   dialog.remove();
   resolve(accepted);
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();
 });
}
async function maintenancePanel(target){
 const {rows}=await api('maintenance-list');
 masterBell?.(rows);
 const partners=window.partnerMasterData.rows;
 const toolbar=node('div','','maintenance-list-toolbar');
 toolbar.append(node('h2','Manutenções ativas e agendadas'),
  button('Agendar manutenção',async()=>openMaintenanceEditor(target,rows,partners)));
 const list=node('section','','commercial-maintenance-list');
 list.append(toolbar);

 for(const row of rows){
  const item=node('div','','item');
  const name=row.scope==='all'?'Todos os parceiros':partners.find(p=>p.id===row.scope)?.name||row.scope;
  item.append(node('span',row.active?'Em andamento':'Agendada','commercial-state '+(row.active?'is-active':'')),node('strong',name),
   node('p',maintenanceDate.format(new Date(row.startsAt))+' até '+(row.endsAt?maintenanceDate.format(new Date(row.endsAt)):'liberação manual')),
   button(row.active?'Encerrar manutenção':'Cancelar agendamento',async()=>{
    const action=row.active?'Encerrar manutenção':'Cancelar agendamento';
    if(!await confirmMaintenance({
     title:action+'?',scope:name,action,
     description:row.active?'O bloqueio desta manutenção será removido.':'O bloqueio previsto para este período será cancelado.'
    }))return;
    await api('maintenance-cancel',{scope:row.scope});
    await maintenancePanel(target);
   }));
  list.append(item);
 }
 if(!rows.length)list.append(node('p','Nenhuma manutenção programada.','muted'));
 target.replaceChildren(list);
}
function openMaintenanceEditor(target,rows,partners){
 const dialog=node('dialog','','slot-dialog maintenance-editor-dialog');
 dialog.setAttribute('aria-labelledby','maintenance-editor-title');
 const title=node('h2','Agendar manutenção');title.id='maintenance-editor-title';
 const scope=node('select','');
 scope.append(new Option('Todos os parceiros','all'));
 for(const p of partners)scope.append(new Option(p.name,p.id));
 const start=input('datetime-local','',{required:''});
 const end=input('datetime-local','',{required:''});
 const mode=node('select','');
 mode.append(new Option('Agendar início e fim','scheduled'),
  new Option('Iniciar agora com horário de término','immediate'),
  new Option('Iniciar agora sem prazo de término','indefinite'));
 const form=node('form','','maintenance-form');
 const startField=field('Início',start),endField=field('Término',end);
 const save=node('button','Agendar manutenção');save.type='submit';
 mode.onchange=()=>{
  startField.hidden=start.disabled=mode.value!=='scheduled';
  endField.hidden=end.disabled=mode.value==='indefinite';
  save.textContent=mode.value==='scheduled'?'Agendar manutenção':'Ativar bloqueio';
 };
 const message=node('p','','slot-message');message.setAttribute('role','status');
 const actions=node('div','','maintenance-editor-actions');
 const cancel=node('button','Cancelar','partner-secondary');cancel.type='button';cancel.onclick=()=>{if(!save.disabled)dialog.close();};
 actions.append(cancel,save);
 form.append(field('Abrangência',scope),field('Tipo de bloqueio',mode),startField,endField,message,actions);
 dialog.addEventListener('cancel',event=>{if(save.disabled)event.preventDefault();});
 form.onsubmit=event=>{
  event.preventDefault();
  run(async()=>{
   if(save.disabled)return;
   const request={scope:scope.value,immediate:mode.value==='immediate',
    indefinite:mode.value==='indefinite',startsAt:start.value,endsAt:end.value};
   const name=scope.selectedOptions[0].text;
   const replacing=rows.some(row=>row.scope===request.scope);
   const startsNow=request.immediate||request.indefinite;
   save.disabled=true;
   try{
    if(startsNow||replacing){
     const detail=request.indefinite?'O acesso será bloqueado agora até a liberação pelo Master.'
      :startsNow?'O acesso será bloqueado agora e voltará no horário informado.'
      :'O novo período substituirá a manutenção já registrada.';
     const accepted=await confirmMaintenance({
      title:startsNow?'Ativar bloqueio?':'Substituir manutenção?',
      description:replacing&&startsNow?detail+' A manutenção atual será substituída.':detail,
      scope:name,action:startsNow?'Ativar bloqueio':'Substituir'
     });
     if(!accepted)return;
    }
    await api('maintenance-save',request);
    dialog.close();
    await maintenancePanel(target);
    status.textContent='Manutenção salva.';
   }catch(error){
    if(!dialog.open)throw error;
    message.textContent=error.message;
   }finally{save.disabled=false;}
  });
 };
 dialog.append(title,node('p','Horário de Brasília. Bloqueios sem prazo exigem liberação manual.','muted'),form);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);
 dialog.showModal();
}
const partnerWelcomeId=id=>'partner:'+id;
function showPartnerWelcome(){
 const id=previewPartnerId||firebase.auth().currentUser?.uid;
 if(!id||!partnerInstitutionName)return;
 return window.SE7Welcome?.show({id:partnerWelcomeId(id),name:partnerInstitutionName,
  title:'Painel de Parceiros EJA',role:'Instituição parceira',footer:'Parceiros EJA'});
}
async function watchPartnerMaintenance(){
 const panel=node('dialog','','partner-maintenance-screen');
 panel.setAttribute('aria-labelledby','maintenance-title');
 panel.addEventListener('cancel',event=>event.preventDefault());
 const card=node('div','','partner-maintenance-card');
 const symbol=node('img','');symbol.src='/assets/se7-brand-symbol.svg';symbol.alt='SE7';
 const title=node('h2','Sistema em manutenção');title.id='maintenance-title';
 const message=node('p','');
 const returnText=node('p','','muted');
 const feedback=node('p','');feedback.setAttribute('role','status');feedback.className='maintenance-feedback';
 const actions=node('div','','maintenance-screen-actions');
 const verify=button('Verificar liberação',async()=>{
  feedback.textContent='Verificando…';
  try{await check();feedback.textContent=panel.open?'A manutenção continua em andamento.':'';}
  catch{feedback.textContent='Não foi possível verificar agora. Tente novamente.';}
 });
 const exit=button(previewPartnerId?'Voltar à gestão':'Sair',async()=>{
  if(previewPartnerId){location.href='/app-parceiro.html';return;}
  await firebase.auth().signOut();
  location.reload();
 });
 exit.className='partner-secondary';
 actions.append(verify,exit);
 card.append(symbol,title,message,returnText,actions,feedback);
 panel.append(card);
 document.body.append(panel);
 let ready=false,checking;
 async function update(){
  const {maintenance,license,dashboard}=await partnerApi('maintenance-status',{workspace:true,dashboard:!ready});
  if(maintenance){
   document.body.classList.remove('consultant-nav-open');
   message.textContent=maintenance.message;
   returnText.textContent=maintenance.endsAt
    ?'Previsão de retorno: '+maintenanceDate.format(new Date(maintenance.endsAt))+' (horário de Brasília).'
    :'Aguardando liberação da equipe.';
   if(!panel.open){
    for(const dialog of document.querySelectorAll('dialog[open]'))dialog.close();
    panel.showModal();
   }
   return;
  }
  if(license.blocked||license.simulate){
   $('partner').hidden=true;
   if(panel.open)panel.close();
   await showTrialGate(license,license.simulate);
   return;
  }
  if($('partner-trial-gate')&&$('partner').hidden){$('partner-trial-gate').remove();location.reload();return;}
  if(!ready){
   await partner(dashboard);
   setupWorkspace('parceiro');
   $('logout').hidden=!!previewPartnerId;
   $('partner-retry').hidden=true;
   status.textContent='';
   ready=true;
   await showPartnerWelcome();
  }
  $('partner').hidden=false;
  if(panel.open)panel.close();
 }
 function check(){
  if(!checking)checking=update().finally(()=>{checking=null;});
  return checking;
 }
 const tick=()=>{if(document.visibilityState!=='hidden')void check().catch(()=>{});};
 setInterval(tick,30000);
 document.addEventListener('visibilitychange',tick);
 await check();
}
async function monthlyList(target,id){
 const {rows}=await api('monthly-list',id?{id}:{});
 let list=target.querySelector('.commercial-invoices');
 if(!list){list=node('div','','commercial-invoices');target.append(list);}
 list.replaceChildren(node('h3','Boletos mensais'));
 const labels={paid:'Pago',issued:'Emitido',overdue:'Vencido',reserved:'Pendente',sending:'Em confirmação',review:'Em análise'};
 for(const row of rows){
  const item=node('div','','item');
  item.append(node('strong',row.due.split('-').reverse().join('/')+' · '+money(row.amountCents)+' · '+(labels[row.state]||'Pendente')),
   node('p','Plano '+money(row.totals.base)+' · Vagas '+money(row.totals.students)+' · Usuários '+money(row.totals.operators)));
  if(row.url&&['issued','overdue'].includes(row.state)){
   const link=node('a','Abrir boleto','partner-back');link.href=row.url;link.target='_blank';link.rel='noopener noreferrer';item.append(link);
  }
  list.append(item);
 }
 if(!rows.length)list.append(node('p','Nenhum boleto emitido.','muted'));
}
async function operatorPixDialog(person,monthlyCents,consolidated,onPaid){
 const dialog=node('dialog','','slot-dialog');
 dialog.setAttribute('aria-label','Mensalidade do usuário adicional');
 const tax=input('text','',{maxlength:18,placeholder:'CPF ou CNPJ do pagador'});
 const result=node('div','');
 let requestId=person.orderId||crypto.randomUUID();
 let exists=!!person.orderId;
 const generate=button(person.orderId?'Consultar pagamento':'Gerar Pix',async()=>{
  const order=exists?await api('slots-status',{requestId}):
   await api('slots-buy',{requestId,operatorId:person.id,operatorMonthlyCents:monthlyCents,cpfCnpj:tax.value});
  requestId=order.id;
  exists=true;
  if(order.state==='paid'){dialog.close();await onPaid();return;}
  result.replaceChildren(node('p',order.state==='review'?'Cobrança em revisão. Consulte a equipe financeira.':'Aguardando confirmação do Pix.'));
  generate.textContent='Consultar pagamento';
  if(order.pix){
   const image=node('img','','slot-qr');image.alt='QR Code Pix';
   image.src='data:image/png;base64,'+order.pix.encodedImage;
   result.append(image,field('Pix Copia e Cola',input('text',order.pix.payload,{readonly:''})),
    button('Copiar Pix',()=>navigator.clipboard.writeText(order.pix.payload)));
  }
 });
 dialog.append(node('h2',consolidated?'Adesão do usuário adicional':'Mensalidade do usuário adicional'),node('p',person.name+' · '+money(monthlyCents)+(consolidated?' de adesão e '+money(Math.round(monthlyCents/2))+' na fatura mensal.':' por 30 dias.')),
  result);
 if(!exists)dialog.append(field('CPF ou CNPJ do pagador',tax));
 const actions=node('div','','commercial-inline-actions');
 actions.append(button('Fechar',async()=>dialog.close()),generate);
 dialog.append(actions);document.body.append(dialog);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.showModal();
}
async function operatorsPanel(target){
 const {rows,included,monthlyCents,consolidated,trial}=await partnerApi('operators-list');
 const count=rows.filter(row=>!row.extra).length;
 const form=node('form','','maintenance-form');
 const name=input('text','',{required:'',minlength:3,maxlength:120});
 const email=input('email','',{required:'',maxlength:200});
 const password=input('password','',{required:'',minlength:8,autocomplete:'new-password'});
 const submit=node('button','Cadastrar usuário operacional');submit.type='submit';
 const label=count<included?'Acesso incluído no plano':trial?'Limite de usuários da demonstração atingido.':'Usuário extra, com ativação após pagamento';
 if(trial&&count>=included)submit.disabled=true;
 form.append(field('Nome',name),field('E-mail',email),field('Senha inicial',password),node('p',label,'muted'),submit);
 form.onsubmit=event=>{
  event.preventDefault();
  run(async()=>{
   if(submit.disabled)return;
   submit.disabled=true;
   try{
    await partnerApi('operators-create',{name:name.value,email:email.value,password:password.value});
    await operatorsPanel(target);
    status.textContent='Usuário cadastrado.';
   }finally{password.value='';submit.disabled=false;}
  });
 };
 const list=node('div','');
 list.append(node('h2','Usuários cadastrados'));
 for(const person of rows){
  const item=node('div','','item');
  const state=person.extra?(person.active?(person.recurring?'Incluído no boleto mensal':'Ativo até '+date(person.paidUntil)):'Aguardando pagamento'):'Incluído no plano';
  item.append(node('strong',person.name),node('p',person.email+' · '+state));
  if(person.extra&&!person.recurring&&(monthlyCents||person.orderId))item.append(button(person.orderId?'Consultar Pix':person.active?'Renovar acesso':'Pagar mensalidade',async()=>{
   await operatorPixDialog(person,monthlyCents,consolidated,()=>operatorsPanel(target));
  }));
  const remove=button('Desativar acesso',async()=>{
   if(!await confirmMaintenance({title:'Desativar acesso?',scope:person.name,description:'O usuário perderá o acesso ao painel do parceiro.',action:'Desativar'}))return;
   await partnerApi('operators-remove',{id:person.id});
   await operatorsPanel(target);
  });
  remove.className='partner-secondary';item.append(remove);list.append(item);
 }
 if(!rows.length)list.append(node('p','Nenhum usuário operacional cadastrado.','muted'));
 target.replaceChildren(node('h2','Usuários e acessos'),node('p',count+' de '+included+' acessos incluídos usados. O titular tem acesso próprio.','muted'),
  node('p',monthlyCents?'Usuário adicional: '+money(monthlyCents)+(consolidated?' de adesão e '+money(Math.round(monthlyCents/2))+' na fatura mensal.':' por 30 dias, com renovação via Pix.'):'Preço de usuário adicional ainda não definido pela gestão comercial.','muted'),form,list);
}
function refreshMasterOverview(rows,plans){
 const area=$('master-metrics');if(!area)return;
 const metrics=[
  ['Parceiros',rows.length,'users','total'],
  ['Ativos',rows.filter(p=>p.state==='active').length,'circle-check','active'],
  ['Em experiência',rows.filter(p=>p.state==='trial').length,'hourglass-half','trial'],
  ['Expirados',rows.filter(p=>p.state==='expired').length,'clock','expired'],
  ['Planos disponíveis',plans.filter(p=>p.active).length,'clipboard-list','plans']
 ];
 area.replaceChildren(...metrics.map(([label,total,symbol,tone])=>{
  const card=node('article','','commercial-stat commercial-stat-'+tone);
  const icon=node('i','','fa-solid fa-'+symbol);icon.setAttribute('aria-hidden','true');
  card.append(icon,node('strong',String(total)),node('span',label));
  return card;
 }));
}
async function restore(){
 const loading=$('partner-loading');
 try{
  const user=await SE7.ready();
  if(!user){location.replace('/index.html');return;}
  const session=await SE7.api('session');
  if(session.role==='master'){
   previewPartnerId=new URLSearchParams(location.search).get('preview');
   if(previewPartnerId){await watchPartnerMaintenance();return;}
   await master();
   setupWorkspace('master');
   refreshMasterOverview(window.partnerMasterData.rows,window.partnerMasterData.plans);
   $('master').hidden=false;
  }else if(session.role==='parceiro'){
   await watchPartnerMaintenance();
  }else throw Error('Conta sem acesso ao painel de parceiros.');
 }catch(error){
  status.textContent=error.message||'Não foi possível abrir o painel.';
  $('partner-retry').hidden=false;
  $('logout').hidden=!firebase.auth().currentUser;
 }finally{
  loading.hidden=true;
 }
}
$('partner-retry').onclick=()=>location.reload();
$('loginForm').onsubmit=e=>{e.preventDefault();run(async()=>{const f=new FormData(e.target);await firebase.auth().setPersistence(firebase.auth.Auth.Persistence.LOCAL);const {user}=await firebase.auth().signInWithEmailAndPassword(f.get('email'),f.get('password'));window.SE7Welcome?.reset(partnerWelcomeId(user.uid));location.reload();});};
$('logout').onclick=()=>run(async()=>{await firebase.auth().signOut();location.reload();});
for(const [id,mode] of [['single','prova-unica'],['modular','modular']])$(id).onclick=()=>run(async()=>{if(previewPartnerId&&!demoProfile)throw Error('Visualização somente para consulta.');await partnerApi('demo-add',{mode});await partner();});
$('partner-share').onclick=()=>run(async()=>{
 const url=$('link').value;
 const dialog=node('dialog','','slot-dialog partner-share-dialog');
 dialog.setAttribute('aria-labelledby','partner-share-title');
 const title=node('h2','Compartilhar matrícula');title.id='partner-share-title';
 const close=node('button','','partner-share-close');close.type='button';close.autofocus=true;
 close.setAttribute('aria-label','Fechar');close.append(planIcon('xmark'));close.onclick=()=>dialog.close();
 const header=node('div','','partner-share-header');
 header.append(planIcon('share-nodes'),title,close);
 const preview=node('p',url,'partner-share-url');preview.title=url;
 const linkBox=node('div','','partner-share-link');linkBox.append(node('span','Link exclusivo de matrícula'),preview);
 const actions=node('div','','partner-share-actions');
 const feedback=node('p','','partner-share-feedback');feedback.setAttribute('role','status');feedback.hidden=true;
 const copy=button('',async()=>{
  feedback.hidden=false;
  try{await navigator.clipboard.writeText(url);feedback.textContent='Link copiado.';}
  catch{feedback.textContent='Não foi possível copiar o link.';}
 });
 copy.append(planIcon('copy'),document.createTextNode('Copiar link'));
 const whatsapp=node('a','','partner-back partner-share-whatsapp');
 whatsapp.href='https://wa.me/?text='+encodeURIComponent('Faça sua matrícula EJA: '+url);
 whatsapp.target='_blank';whatsapp.rel='noopener noreferrer';
 const whatsappIcon=node('i','','fa-brands fa-whatsapp');
 whatsappIcon.setAttribute('aria-hidden','true');
 whatsapp.append(whatsappIcon,document.createTextNode('WhatsApp'));
 actions.append(copy,whatsapp);
 dialog.append(header,linkBox,actions,feedback);
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);dialog.showModal();
});
$('partner-enroll').onclick=()=>run(async()=>{const d=node('dialog','','partner-enroll-dialog');const bar=node('div','','partner-enroll-toolbar');bar.append(node('strong','Nova matrícula'),button('Fechar',async()=>d.close()));const frame=node('iframe','');frame.title='Ficha de matrícula do parceiro';frame.src='/app-aluno.html?matricula=parceiro'+(demoProfile||trialProfile?'&demonstracao=1'+(previewPartnerId?'&preview='+encodeURIComponent(previewPartnerId):''):'');d.append(bar,frame);function saved(e){if(e.origin===location.origin&&e.source===frame.contentWindow&&e.data?.type==='se7-partner-enrollment-saved')void run(partner);}window.addEventListener('message',saved);d.addEventListener('close',()=>{window.removeEventListener('message',saved);d.remove();});document.body.append(d);d.showModal();});
const registrationToken=new URLSearchParams(location.hash.slice(1)).get('cadastro');
if(registrationToken)showPartnerRegistration(registrationToken);
else void restore();