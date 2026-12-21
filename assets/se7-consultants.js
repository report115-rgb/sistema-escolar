(() => {
 const $=id=>document.getElementById(id);
 const element=(tag,value)=>{const node=document.createElement(tag);if(value!==undefined)node.textContent=value;return node;};
 const money=cents=>new Intl.NumberFormat('pt-BR',{style:'currency',currency:'BRL'}).format(cents/100);
 const date=iso=>new Date(iso).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'});
 const compactDate=value=>{
  if(!value)return '—';
  if(/^\d{4}-\d{2}-\d{2}$/.test(value))return value.split('-').reverse().join('/');
  return Number.isFinite(Date.parse(value))?new Intl.DateTimeFormat('pt-BR',{
   timeZone:'America/Fortaleza',day:'2-digit',month:'2-digit',year:'numeric',hour:'2-digit',minute:'2-digit'
  }).format(new Date(value)):'—';
 };
 const action=(label,handler)=>{
  const button=element('button',label);button.type='button';button.className='consultant-button';
  button.addEventListener('click',()=>void handler(button));return button;
 };
 function table(headers){
  const table=element('table'),head=table.createTHead().insertRow();
  for(const label of headers){const th=element('th',label);th.scope='col';head.append(th);}
  return {table,body:table.createTBody()};
 }
 function mobileLabels(node){
  const header=node.tHead.rows[0];
  node.classList.add('consultant-responsive-table');
  for(const row of node.tBodies[0].rows){
   for(const [index,cell] of Array.from(row.cells).entries()){
    const label=element('span',header.cells[index].textContent);
    label.className='consultant-cell-label';
    label.setAttribute('aria-hidden','true');
    cell.prepend(label);
   }
  }
 }
 async function busy(control,status,work){
  if(control.disabled)return;control.disabled=true;status.textContent='Aguarde…';
  try{await work();status.textContent='';}catch(error){status.textContent=error.message;}finally{control.disabled=false;}
 }
 const payoutState=row=>row.state==='paid'?'Pago':row.state==='cancelled'?'Cancelado':'Solicitado';
 const payoutDate=row=>row.paymentDate?compactDate(row.paymentDate):row.paidAt?date(row.paidAt):'—';
 async function viewPayoutReceipt(load,id){
  const modal=element('dialog');
  modal.className='consultant-artwork-dialog consultant-receipt-viewer';
  modal.setAttribute('aria-label','Comprovante de repasse');
  const header=element('header'), tools=element('div');
  const download=element('a','Baixar');
  download.className='consultant-button';download.hidden=true;
  tools.append(download,action('Fechar',()=>modal.close()));
  header.append(element('h3','Comprovante de repasse'),tools);
  const status=element('p','Carregando comprovante…');
  status.setAttribute('role','status');
  const viewport=element('div');
  viewport.className='consultant-receipt-viewport';
  viewport.tabIndex=0;
  viewport.setAttribute('aria-label','Prévia do comprovante');
  const controls=element('div');
  controls.className='consultant-receipt-controls';controls.hidden=true;
  let url,task,preview,zoom=100,pageNumber=1;
  const minus=action('−',()=>setZoom(zoom-25)), reset=action('100%',()=>setZoom(100)), plus=action('+',()=>setZoom(zoom+25));
  minus.setAttribute('aria-label','Diminuir zoom');
  plus.setAttribute('aria-label','Aumentar zoom');
  reset.setAttribute('aria-label','Restaurar zoom');
  const previous=action('Anterior',()=>showPage(pageNumber-1)),next=action('Próxima',()=>showPage(pageNumber+1));
  previous.hidden=next.hidden=true;
  function setZoom(value){
   zoom=value;
   preview.style.width=zoom+'%';
   minus.disabled=zoom===75;plus.disabled=zoom===300;
   reset.textContent=zoom+'%';
  }
  let pdf;
  async function showPage(number){
   previous.disabled=next.disabled=true;
   try{
    const page=await pdf.getPage(number);
    if(!modal.open)return;
    const size=page.getViewport({scale:1});
    const pageView=page.getViewport({scale:Math.min(3,2400/Math.max(size.width,size.height))});
    const canvas=element('canvas');
    canvas.width=Math.ceil(pageView.width);canvas.height=Math.ceil(pageView.height);
    await page.render({canvas,viewport:pageView}).promise;
    if(!modal.open)return;
    canvas.setAttribute('aria-label','Página '+number+' do comprovante');
    preview=canvas;viewport.replaceChildren(canvas);viewport.scrollTo(0,0);
    pageNumber=number;setZoom(zoom);controls.hidden=false;
    status.textContent='Página '+number+' de '+pdf.numPages;
    previous.hidden=next.hidden=pdf.numPages<2;
    previous.disabled=number===1;next.disabled=number===pdf.numPages;
   }catch{if(modal.open)status.textContent='Prévia indisponível. Use Baixar para abrir o comprovante.';}
  }
  controls.append(minus,reset,plus,previous,next);
  modal.append(header,controls,status,viewport);
  document.body.append(modal);
  modal.addEventListener('close',()=>{
   if(task)void task.destroy().catch(()=>{});
   if(url)URL.revokeObjectURL(url);
   modal.remove();
  },{once:true});
  modal.showModal();
  try{
   const file=await load(id);
   if(!modal.open)return;
   const bytes=Uint8Array.from(atob(file.base64),character=>character.charCodeAt(0));
   url=URL.createObjectURL(new Blob([bytes],{type:file.mime}));
   download.href=url;download.download=file.name;download.hidden=false;
   if(file.mime==='application/pdf'){
    const viewer=await import('/assets/pdfjs/pdf.min.mjs');
    if(!modal.open)return;
    viewer.GlobalWorkerOptions.workerSrc='/assets/pdfjs/pdf.worker.min.mjs';
    task=viewer.getDocument({url,useWasm:false,isEvalSupported:false});
    pdf=await task.promise;
    if(modal.open)await showPage(1);
   }else{
    preview=element('img');preview.alt='Comprovante de repasse';preview.src=url;
    viewport.append(preview);
    await preview.decode();
    if(!modal.open)return;
    setZoom(100);controls.hidden=false;status.textContent='';
   }
  }catch(error){
   if(modal.open)status.textContent=download.hidden?error.message:'Prévia indisponível. Use Baixar para abrir o comprovante.';
  }
 }
 function reserveWhatsAppTab(){
  try{
   const tab=window.open('about:blank','_blank');
   if(!tab)return null;
   tab.opener=null;
   tab.document.title='Aviso de pagamento';
   tab.document.body.textContent='Preparando aviso para abrir no WhatsApp…';
   return tab;
  }catch{return null;}
 }
 function showWhatsAppLink(url,number){
  const modal=element('dialog');
  modal.className='consultant-artwork-dialog consultant-payout-dialog';
  modal.setAttribute('aria-label','Aviso de pagamento no WhatsApp');
  const link=element('a','Abrir WhatsApp');
  link.className='consultant-button';
  link.href=url;link.target='_blank';link.rel='noopener noreferrer';
  const controls=element('div');
  controls.className='consultant-payout-controls';
  controls.append(link,action('Fechar',()=>modal.close()));
  const guidance=number?'Confira a mensagem no WhatsApp e toque em enviar.'
   :'Escolha o consultor no WhatsApp, confira a mensagem e toque em enviar.';
  modal.append(element('h3','Aviso de pagamento'),element('p',guidance),controls);
  document.body.append(modal);
  modal.addEventListener('close',()=>modal.remove(),{once:true});
  modal.showModal();
 }
 async function openPayoutWhatsApp(id,tab){
  try{
   const {number,message}=await SE7.api('eja-consultant-payout-whatsapp',{id});
   const url=new URL('https://wa.me/');
   if(number)url.pathname=number;
   url.search='?text='+encodeURIComponent(message);
   if(tab&&!tab.closed){
    try{tab.location.replace(url.href);return;}
    catch{tab.close();}
   }
   showWhatsAppLink(url.href,number);
  }catch(error){
   if(tab&&!tab.closed)tab.close();
   throw error;
  }
 }
 function openPayoutRegistration(row,refresh,status){
  const modal=element('dialog');
  modal.className='consultant-artwork-dialog consultant-payout-dialog';
  modal.setAttribute('aria-labelledby','consultant-payout-dialog-title');
  const title=element('h3','Registrar pagamento');
  title.id='consultant-payout-dialog-title';
  const form=element('form'),dateLabel=element('label','Data do pagamento'),fileLabel=element('label','Anexar comprovante');
  const paidOn=element('input'),fileInput=element('input');
  paidOn.type='date';paidOn.required=true;
  paidOn.max=new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza'}).format(new Date());
  fileInput.type='file';fileInput.accept='application/pdf,image/jpeg';
  dateLabel.append(paidOn);
  fileLabel.append(fileInput,element('small','Opcional. PDF ou JPEG de até 500 KB.'));
  const feedback=element('p');
  feedback.setAttribute('role','status');
  const controls=element('div');
  controls.className='consultant-payout-controls';
  const save=element('button','Salvar pagamento e abrir WhatsApp');
  save.type='submit';save.className='consultant-button';save.dataset.busyManaged='';
  const close=action('Voltar',()=>modal.close());
  controls.append(save,close);
  form.append(dateLabel,fileLabel,feedback,controls);
  modal.append(title,element('p',row.consultantName+' · '+money(row.cents)),form);
  document.body.append(modal);
  modal.addEventListener('close',()=>modal.remove(),{once:true});
  modal.addEventListener('cancel',event=>{if(save.disabled)event.preventDefault();});
  form.addEventListener('submit',event=>{
   event.preventDefault();
   close.disabled=true;
   void busy(save,feedback,async()=>{
    const file=fileInput.files[0];
    if(file?.size>512000)throw Error('O comprovante deve ter até 500 KB.');
    if(file&&!['application/pdf','image/jpeg'].includes(file.type))throw Error('Envie um arquivo PDF ou JPEG.');
    const tab=reserveWhatsAppTab();
    try{
     let attachment;
     if(file){
      const bytes=new Uint8Array(await file.arrayBuffer());
      let binary='';
      for(let offset=0;offset<bytes.length;offset+=8192)binary+=String.fromCharCode(...bytes.subarray(offset,offset+8192));
      attachment={name:file.name,mime:file.type,base64:btoa(binary)};
     }
     await SE7.api('eja-consultant-payout-save',{id:row.id,paymentDate:paidOn.value,file:attachment});
    }catch(error){
     if(tab&&!tab.closed)tab.close();
     throw error;
    }
    modal.close();
    const [noticeResult,refreshResult]=await Promise.allSettled([openPayoutWhatsApp(row.id,tab),refresh()]);
    const messages=['Pagamento registrado.'];
    if(noticeResult.status==='rejected')messages.push('O aviso não abriu. Tente novamente pelo repasse pago.');
    if(refreshResult.status==='rejected')messages.push('Atualize a lista para conferi-lo.');
    status.textContent=messages.join(' ');
   }).finally(()=>{close.disabled=false;});
  });
  modal.showModal();
 }
 function payoutHistory(target,rows,loadReceipt){
  const cards=element('ul');
  cards.className='consultant-payout-list consultant-payout-history';
  for(const row of rows){
   const card=element('li');
   card.className='consultant-payout-card';
   const header=element('div');
   header.className='consultant-history-header';
   const amount=element('strong',money(row.cents));
   amount.className='consultant-payout-amount';
   const badge=element('span',payoutState(row));
   badge.className='consultant-payout-state';
   badge.dataset.state=row.state;
   header.append(amount,badge);
   const dates=element('dl');
   const fields=[['Solicitado em',compactDate(row.at)]];
   if(row.state==='paid')fields.push(['Pago em',compactDate(row.paymentDate||row.paidAt)]);
   for(const [label,value] of fields){
    const field=element('div');
    field.append(element('dt',label),element('dd',value));
    dates.append(field);
   }
   card.append(header,dates);
   if(row.bonusCents)card.append(element('small','Bônus incluído: '+money(row.bonusCents)));
   if(row.hasReceipt){
    const view=action('Ver comprovante',()=>viewPayoutReceipt(loadReceipt,row.id));
    view.setAttribute('aria-haspopup','dialog');
    const icon=element('i');
    icon.className='fa-solid fa-eye';
    icon.setAttribute('aria-hidden','true');
    view.prepend(icon);
    card.append(view);
   }
   cards.append(card);
  }
  const empty=element('p','Nenhuma solicitação registrada.');
  empty.className='consultant-empty';
  target.replaceChildren(rows.length?cards:empty);
 }
 function managedPayments(target,rows,refresh,status){
  const cards=element('div');
  cards.className='consultant-payout-list';
  for(const row of rows){
   const card=element('article');
   card.className='consultant-payout-card';
   const header=element('div'),identity=element('div');
   header.className='consultant-payout-heading';
   identity.append(element('h4',row.consultantName),element('p','Solicitado em '+date(row.at)));
   const badge=element('span',payoutState(row));
   badge.className='consultant-payout-state';
   badge.dataset.state=row.state;
   header.append(identity,badge);
   const amount=element('strong',money(row.cents));
   amount.className='consultant-payout-amount';
   card.append(header,amount);
   const detail=element('div');
   detail.className='consultant-payout-detail';
   card.append(detail);
   cards.append(card);
   const items=element('details');
   items.append(element('summary',row.bonusCents?'Ver composição do repasse':'Ver indicações'));
   const list=element('ul');
   for(const item of row.items)list.append(element('li',item.name+' · '+money(item.cents)));
   if(row.bonusCents)list.append(element('li','Bônus de indicações · '+money(row.bonusCents)));
   items.append(list);detail.append(items);
   if(row.state==='paid'){
    detail.append(element('p','Pago em '+payoutDate(row)));
    const paidActions=element('div');
    paidActions.className='consultant-payout-controls';
    if(row.hasReceipt)paidActions.append(action('Ver comprovante',()=>viewPayoutReceipt(
     id=>SE7.api('eja-consultant-payout-receipt-get',{id}),row.id)));
    paidActions.append(action('Avisar pelo WhatsApp',button=>busy(button,status,()=>openPayoutWhatsApp(row.id,reserveWhatsAppTab()))));
    detail.append(paidActions);
   }
   if(row.state!=='requested')continue;
   const pix=element('div');
   pix.className='consultant-payout-pix';
   pix.append(element('strong','Chave Pix'),element('span',row.pix));
   detail.append(pix);
   const actions=element('div');
   actions.className='consultant-payout-controls';
   detail.append(actions);
   actions.append(action('Registrar pagamento',()=>openPayoutRegistration(row,refresh,status)),action('Cancelar solicitação',button=>busy(button,status,async()=>{
    if(!confirm('Cancelar a solicitação e devolver as comissões elegíveis ao saldo?'))return;
    await SE7.api('eja-consultant-request-cancel',{id:row.id});await refresh();
   })));
  }
  target.replaceChildren(rows.length?cards:element('p','Nenhuma solicitação registrada.'));
 }
 async function manage(root,role){
  const status=root.querySelector('[data-consultant-status]')||root.querySelector('[role=status]'),payouts=root.querySelector('[data-payouts]');
  const roster=root.querySelector('[data-roster]');
  const payoutToggle=root.querySelector('#consultant-payout-open');
  let payoutRefresh;
  function refreshPayouts(){
   if(payoutRefresh)return payoutRefresh;
   payoutRefresh=(async()=>{
    const {requests}=await SE7.api('eja-consultant-requests');
    if(payoutToggle){
     const pending=requests.some(row=>row.state==='requested');
     payoutToggle.querySelector('[data-payout-alert]').hidden=!pending;
     window.dispatchEvent(new CustomEvent('se7:payout-pending',{detail:{pending}}));
     if(pending)payoutToggle.setAttribute('aria-label','Repasse consultor, solicitações pendentes');
     else payoutToggle.removeAttribute('aria-label');
    }
    managedPayments(payouts,requests,refreshPayouts,status);
   })().finally(()=>{payoutRefresh=null;});
   return payoutRefresh;
  }
  async function refreshRoster(){
   const {rows}=await SE7.api('eja-consultant-list');
   const cards=element('div');cards.className='consultant-roster-grid';
   for(const row of rows){
    const card=element('article');card.className='consultant-roster-card';
    const header=element('header');
    const state=element('span',row.active?'Ativo':'Inativo');
    state.className='consultant-roster-state';
    state.dataset.active=String(row.active);
    header.append(element('h3',row.name),state);

    const details=element('dl');
    const cpf=(row.cpf||'').replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4');
    const birthDate=row.birthDate?.replace(/^(\d{4})-(\d{2})-(\d{2})$/,'$3/$2/$1');
    for(const [label,value,wide] of [['E-mail',row.email,true],['CPF',cpf],
      ['Data de nascimento',birthDate],['Endereço',row.address,true]]){
     const field=element('div');
     if(wide)field.className='consultant-roster-wide';
     field.append(element('dt',label),element('dd',value||'Não informado'));
     details.append(field);
    }
    const toggle=action(row.active?'Desativar':'Ativar',button=>busy(button,status,async()=>{
     await SE7.api('eja-consultant-state',{id:row.id,active:!row.active});await refreshRoster();
    }));
    card.append(header,details,toggle);
    cards.append(card);
   }
   roster.replaceChildren(rows.length?cards:element('p','Nenhum consultor cadastrado.'));
  }
  if(role==='master'){
   const rosterToggle=$('consultant-roster-open');
   const artwork=$('consultant-artwork-admin'),artworkToggle=$('consultant-artwork-open');
   const payoutPanel=$('consultant-payout-admin');
   const panels=[
    [rosterToggle,roster,refreshRoster],
    [payoutToggle,payoutPanel,refreshPayouts],
   ];
   for(const [toggle,panel,load] of panels){
    toggle.onclick=async()=>{
     const open=panel.hidden;
     status.textContent='';
     for(const [button,section] of panels){
      const expanded=section===panel&&open;
      section.hidden=!expanded;
      button.setAttribute('aria-expanded',String(expanded));
      for(const name of ['bg-blue-700','text-white'])button.classList.toggle(name,expanded);
     }
     if(open&&load){
      try{await load();}catch(error){if(!panel.hidden)status.textContent=error.message;}
     }
    };
   }
   artworkToggle.onclick=()=>artwork.showModal();
   $('consultant-artwork-close').onclick=()=>artwork.close();
   void window.SE7ConsultantArtwork.manage(artwork);
  }
  try{await refreshPayouts();}catch(error){status.textContent=error.message;}
 }
 function openEnrollmentBoletos(row,operation){
  const dialog=element('dialog');
  dialog.className='consultant-boleto-dialog';
  dialog.setAttribute('aria-labelledby','consultant-boleto-title');
  const icon=(name,brand=false)=>{
   const glyph=element('i');
   glyph.className=(brand?'fa-brands ':'fa-solid ')+'fa-'+name;
   glyph.setAttribute('aria-hidden','true');
   return glyph;
  };

  const header=element('header');
  header.className='consultant-boleto-header';
  const symbol=element('span');
  symbol.className='consultant-boleto-symbol';
  symbol.append(icon('file-invoice'));
  const title=element('h3','Boletos da matrícula');
  title.id='consultant-boleto-title';
  const close=action('',()=>dialog.close());
  close.className='consultant-boleto-close';
  close.setAttribute('aria-label','Fechar janela de boletos');
  close.autofocus=true;
  close.append(icon('xmark'));
  header.append(symbol,title,close);

  const student=element('p');
  student.className='consultant-boleto-student';
  student.append(icon('user'),element('span',row.name));
  const list=element('div');
  list.className='consultant-boleto-list';
  dialog.append(header,student,list);
  const downloadUrls=[];

  for(const boleto of row.boletos){
   const section=element('section');
   section.className='consultant-boleto-card';
   const term=element('h4',boleto.term+'ª parcela');
   const details=element('dl');
   details.className='consultant-boleto-details';
   const amount=element('div');
   amount.append(element('dt','Valor'),element('dd',money(boleto.amountCents)));
   const due=element('div');
   const dueLabel=element('dt','Vencimento');
   dueLabel.prepend(icon('calendar-days'));
   due.append(dueLabel,element('dd',compactDate(boleto.dueDate)));
   details.append(amount,due);

   const feedback=element('p');
   feedback.className='consultant-boleto-feedback';
   feedback.setAttribute('role','status');
   const actions=element('div');
   actions.className='consultant-boleto-actions';
   const button=action('Verificar e compartilhar PDF',async control=>{
    if(control.disabled)return;
    control.disabled=true;
    feedback.dataset.state='loading';
    feedback.textContent='Verificando a parcela e preparando o PDF…';
    try{
     const {base64,name}=await operation('boleto-get',{studentId:row.id,term:boleto.term,format:'pdf'});
     if(!dialog.open)return;
     const bytes=Uint8Array.from(atob(base64),character=>character.charCodeAt(0));
     const file=new File([bytes],name,{type:'application/pdf'});
     const download=element('a','Baixar PDF');
     download.className='consultant-boleto-action consultant-boleto-download';
     download.prepend(icon('download'));
     download.href=URL.createObjectURL(file);
     download.download=file.name;
     downloadUrls.push(download.href);

     const payload={files:[file]};
     feedback.dataset.state='ready';
     if(navigator.share&&navigator.canShare?.(payload)){
      const sharePdf=async()=>{
       try{await navigator.share(payload);}
       catch(error){
        if(error.name!=='AbortError'){
         feedback.dataset.state='error';
         feedback.textContent='Use Baixar PDF para anexar o arquivo no WhatsApp.';
        }
       }
      };
      const share=action('Compartilhar PDF',()=>sharePdf());
      share.className='consultant-boleto-action';
      share.prepend(icon('whatsapp',true));
      actions.replaceChildren(share,download);
      feedback.textContent='Escolha o WhatsApp para enviar o PDF.';
      share.focus();
      // A consulta pode levar mais tempo que a ativação do toque original.
      if(navigator.userActivation?.isActive)void sharePdf();
     }else{
      actions.replaceChildren(download);
      feedback.textContent='Baixe o PDF e anexe o arquivo no WhatsApp.';
      download.focus();
     }
    }catch(error){
     feedback.dataset.state='error';
     feedback.textContent=error.message;
    }finally{control.disabled=false;}
   });
   button.className='consultant-boleto-action';
   button.prepend(icon('file-pdf'));
   actions.append(button);
   section.append(term,details,actions,feedback);
   list.append(section);
  }
  dialog.addEventListener('close',()=>{
   downloadUrls.forEach(url=>URL.revokeObjectURL(url));
   dialog.remove();
  },{once:true});
  document.body.append(dialog);
  dialog.showModal();
 }
 async function dashboard(root,{preview,load,onRows,consultantName,operation=(name,data)=>SE7.api('eja-consultant-'+name,data)}={}){
  const status=$('consultant-dashboard-status'),list=$('consultant-referrals'),summary=$('consultant-summary'),history=$('consultant-history');
  void window.SE7ConsultantArtwork.dashboard(preview,consultantName);
  let currentRequest;
  const celebration=$('consultant-bonus-celebration');
  const uid=firebase.auth().currentUser?.uid;
  const milestoneKey='se7-consultant-bonus:'+uid+(preview?':preview:'+preview:'');
  let seenMilestone=0,celebratedGroup=0,latestBonus;
  try{seenMilestone=Number(localStorage.getItem(milestoneKey))||0;}catch{}
  $('consultant-bonus-dismiss').onclick=()=>{
   celebration.hidden=true;
   celebratedGroup=0;
   renderBonusProgress(latestBonus);
  };

  function renderBonusProgress(bonus){
   const panel=$('consultant-bonus-progress');
   panel.hidden=!bonus;
   if(!bonus)return;
   const count=celebratedGroup===bonus.earnedGroups&&!bonus.progress&&celebratedGroup
    ?bonus.groupSize:bonus.progress;
   $('consultant-bonus-amount').textContent=money(bonus.groupCents);
   $('consultant-bonus-count').textContent=count+'/'+bonus.groupSize;
   const track=$('consultant-bonus-track');
   track.setAttribute('aria-valuenow',count);
   track.setAttribute('aria-valuemax',bonus.groupSize);
   $('consultant-bonus-fill').style.width=(100*count/bonus.groupSize)+'%';
  }

  async function refresh(){
   const result=load?await load():await SE7.api('eja-consultant-dashboard');
   onRows?.(result.rows);
   const balance=row=>row.earnings.reduce((total,entry)=>total+(entry.paid&&!entry.requestId?entry.cents:0),0);
   const commission=result.rows.reduce((total,row)=>total+balance(row),0);
   const bonus=result.bonus;
   const available=commission+(bonus?.availableCents||0);
   const totals=[
    ['Disponível para solicitar',available,'available','fa-wallet'],
    ['Indicações',result.rows.length,'referrals','fa-users'],
    ['Solicitado',result.requests.filter(r=>r.state==='requested').reduce((a,r)=>a+r.cents,0),'requested','fa-clock'],
    ['Pago',result.requests.filter(r=>r.state==='paid').reduce((a,r)=>a+r.cents,0),'paid','fa-check']
   ];
   summary.replaceChildren(...totals.map(([title,cents,state,symbol])=>{
    const box=element('div');box.className='consultant-kpi consultant-kpi-'+state;
    const icon=element('i');icon.className='fa-solid '+symbol;icon.setAttribute('aria-hidden','true');
    const label=element('span',title);label.className='consultant-kpi-label';
    box.append(icon,label,element('strong',state==='referrals'?String(cents):money(cents)));
    if(state==='available'&&bonus?.availableCents)box.append(element('small','Inclui '+money(bonus.availableCents)+' de bônus'));
    return box;
   }));
   latestBonus=bonus;
   if(bonus?.earnedGroups>seenMilestone){
    seenMilestone=celebratedGroup=bonus.earnedGroups;
    try{localStorage.setItem(milestoneKey,String(seenMilestone));}catch{}
    celebration.hidden=false;
    $('consultant-bonus-earned').textContent='Você ganhou um bônus de '+money(bonus.groupCents)+
     ' por mais '+bonus.groupSize+' matrículas indicadas e pagas integralmente.';
    $('consultant-bonus-next-step').textContent=bonus.availableCents
     ?'O bônus já pode ser solicitado em Repasses, na opção Solicitar saldo total.'
     :'Confira o andamento do bônus em Repasses.';
   }
   renderBonusProgress(bonus);
   const payoutBonus=$('consultant-payout-bonus');
   payoutBonus.textContent=bonus?.availableCents?'Bônus disponível: '+money(bonus.availableCents)+'. Incluído em Solicitar saldo total.':'';
   const selected=new Set();
   const request=(ids,all=false)=>async button=>{
    const cents=all?available:result.rows.filter(row=>ids.includes(row.id)).reduce((total,row)=>total+balance(row),0);
    if(!cents){status.textContent='Selecione indicações com saldo disponível.';return;}
    if(!confirm('Solicitar '+money(cents)+' para a chave Pix cadastrada?'))return;
    await busy(button,status,async()=>{
     const fingerprint=JSON.stringify([all,ids.slice().sort()]);
     if(!currentRequest||currentRequest.fingerprint!==fingerprint)currentRequest={fingerprint,id:crypto.randomUUID()};
     await operation('request',{ids,all,expectedCents:cents,requestId:currentRequest.id});
     currentRequest=null;await refresh();
    });
   };
   const columns=['Aluno','Matrícula','Pagamento','Situação','Disponível'];
   const indications=element('ul');
   indications.className='consultant-indication-list';
   const eligible=table(['Selecionar',...columns,'Solicitar']);
   for(const row of result.rows){
    const amount=balance(row);
    const values=[row.name,date(row.at),row.method,row.status,money(amount)];
    const indication=element('li');
    indication.className='consultant-indication';
    const header=element('div');
    header.className='consultant-indication-header';
    const paymentStatus=element('span',row.status);
    paymentStatus.className='consultant-indication-status';
    paymentStatus.dataset.state=row.status==='Pagamento confirmado'||row.status==='2 parcelas pagas'?'paid':
     row.status==='Aguardando pagamento'?'pending':'partial';
    header.append(element('h3',row.name),paymentStatus);
    const details=element('dl');
    for(const [label,value] of [['Matriculado em',compactDate(row.at)],['Pagamento em',compactDate(row.paymentAt)],['Forma de pagamento',row.method],['Valor pago',row.paidCents==null?'—':money(row.paidCents)]]){
     const field=element('div');
     field.append(element('dt',label),element('dd',value));
     details.append(field);
    }
    indication.append(header,details);
    if(row.boletos?.length){
     const boletos=action('Boletos da matrícula',()=>openEnrollmentBoletos(row,operation));
     boletos.setAttribute('aria-haspopup','dialog');
     indication.append(boletos);
    }
    indications.append(indication);
    if(!amount)continue;

    const tr=eligible.body.insertRow(),check=element('input');check.type='checkbox';
    check.setAttribute('aria-label','Selecionar '+row.name);
    check.onchange=()=>{
     if(check.checked)selected.add(row.id);
     else selected.delete(row.id);
     some.disabled=!selected.size;
    };
    tr.insertCell().append(check);
    for(const value of values)tr.insertCell().textContent=value;
    tr.insertCell().append(action('Por aluno',request([row.id])));
   }
   const all=action('Solicitar saldo total',request([],true));all.disabled=!available;
   const some=action('Solicitar selecionados',button=>request([...selected])(button));some.disabled=true;
   mobileLabels(eligible.table);
   const empty=element('p','Nenhuma matrícula indicada ainda.');empty.className='consultant-empty';
   const noBalance=element('p',available?'Nenhuma comissão por aluno disponível para seleção.':'Nenhuma comissão disponível para solicitar.');noBalance.className='consultant-empty';
   list.replaceChildren(result.rows.length?indications:empty);
   $('consultant-payout-actions').replaceChildren(all,some);
   $('consultant-payout-referrals').replaceChildren(commission?eligible.table:noBalance);
   payoutHistory(history,result.requests,id=>operation('payout-receipt-get',{id}));
  }
  $('consultant-refresh').onclick=event=>busy(event.currentTarget,status,refresh);
  try{await refresh();}catch(error){status.textContent=error.message;}
 }
 let catalog;
 function updateEnrollment(){
  const root=$('internal-eja-referral');
  if(!root)return;
  const id=$('edit-student-id').value,student=typeof students==='undefined'?null:students.find(row=>row.id===id);
  const course=typeof courses==='undefined'?null:courses.find(row=>row.id===$('input-student-course').value);
  root.hidden=course?.ejaMode!=='prova-unica'||Boolean(student?.enrollmentRegisteredAt||student?.se7AuthUid);
  const source=$('internal-eja-source'),select=$('internal-eja-consultant'),status=$('internal-eja-referral-status');
  const visible=!root.hidden&&source.value==='consultant';
  $('internal-eja-consultant-label').hidden=!visible;
  if(root.hidden){source.value='';select.value='';}
  if(!visible){select.value='';status.textContent='';return;}
  if(catalog)return;
  catalog=SE7.api('eja-consultant-catalog',{},false).then(({rows})=>{
   select.replaceChildren(new Option('Selecione o consultor',''));
   for(const row of rows)select.add(new Option(row.name,row.id));
   if(!rows.length)status.textContent='Nenhum consultor ativo disponível.';
  }).catch(error=>{catalog=null;status.textContent=error.message;});
 }
 function enrollmentPayload(required=false){
  if(!$('internal-eja-referral')||$('internal-eja-referral').hidden)return {};
  const enrollmentSource=$('internal-eja-source').value,consultantId=$('internal-eja-consultant').value;
  if(required&&!enrollmentSource)throw Error('Informe como o aluno ficou sabendo da EJA Prova Única.');
  if(enrollmentSource==='consultant'&&!consultantId)throw Error('Selecione o consultor que indicou o curso.');
  return {enrollmentSource,consultantId};
 }
 $('internal-eja-source')?.addEventListener('change',updateEnrollment);
 $('internal-eja-consultant')?.addEventListener('pointerdown',updateEnrollment);
 window.SE7Consultants={manage,dashboard,updateEnrollment,enrollmentPayload};
})();
