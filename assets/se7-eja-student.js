(()=>{'use strict';function se7EjaVisual(name){const n=String(name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase().trim();const rules=[[/biolog|ciencia.*natureza/,['🧬','Natureza','#10b981','#063d36']],[/fisic/,['⚛️','Natureza','#22c55e','#123c35']],[/quimic/,['🧪','Natureza','#2dd4bf','#103e42']],[/matematic|algebra|geometri/,['🧮','Exatas','#a78bfa','#35265e']],[/histori/,['🏛️','Humanas','#f59e0b','#513814']],[/geograf/,['🌍','Humanas','#fbbf24','#473617']],[/filosof/,['💡','Humanas','#facc15','#473b17']],[/sociolog/,['👥','Humanas','#fb923c','#503116']],[/espanhol|espan|castelh/,['🗣️','Linguagens','#60a5fa','#153859']],[/arte|artes|artist/,['🎨','Linguagens','#f472b6','#53233d']],[/portugues|lingua portuguesa|redacao|literatura/,['📖','Linguagens','#38bdf8','#123c56']]];for(const [rx,v]of rules)if(rx.test(n))return{icon:v[0],area:v[1],color:v[2],background:v[3]};return{icon:'📚',area:'Disciplina',color:'#a5b4fc',background:'#293759'};}
const E=(t,text)=>{const e=document.createElement(t);if(text!==undefined)e.textContent=text;return e;},money=v=>(v/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'}),br=v=>v?v.split('-').reverse().join('/'):'—';const billingFlights=new Map();let catalog=null,current=null,resumed=false,attempt=null,answers={},sequence=0,dirty=false,flight=null,saveTimer=null,clock=null,offset=0,finishing=false;
const api=SE7.api.bind(SE7);
const enrollmentParams=new URLSearchParams(location.search);
const partnerEnrollment=enrollmentParams.get('matricula')==='parceiro'||enrollmentParams.has('parceiro');
let paymentSelection=null, paymentCourseId='';
function selectedSingleExam(){
 const id=document.getElementById('mat-curso-select')?.value;
 return catalog?.courses.find(course=>course.id===id&&course.isEja);
}
function choice(){
 const course=selectedSingleExam();
 if(!course)return null;
 if(!catalog.ejaConditions?.active){
  if(course.ejaMode==='prova-unica')throw Error('As condições de pagamento estão indisponíveis. Consulte a equipe SE7.');
  return null;
 }
 if(paymentSelection?.courseId!==course.id||paymentSelection.revision!==catalog.ejaConditions.revision){
  document.getElementById('eja-payment-open')?.focus();
  throw Error('Abra as formas de pagamento e confirme sua escolha para continuar a matrícula.');
 }
 const {mode,installments,revision}=paymentSelection;
 return {ejaPaymentMode:mode==='pix'?'cash':mode,...(mode==='pix'?{ejaCashPaymentType:'PIX'}:{}),ejaCardInstallments:installments,ejaPricingRevision:revision};
}
SE7.api=async(action,data={},auth=true)=>{
 if(['signup','eja-consultant-enroll'].includes(action)&&!partnerEnrollment&&!data.student?.partnerId){
  const selected=choice();
  if(selected)data={...data,student:{...data.student,...selected}};
 }
 let result;
 try{result=await api(action,data,auth);}
 catch(error){
  if(['signup','eja-consultant-enroll'].includes(action)&&paymentSelection&&error.message?.includes('As condições da EJA foram atualizadas')){
   try{
    catalog=await api('catalog',{},false);
    paymentSelection=null;
    drawChoice();
    document.getElementById('eja-payment-open')?.focus();
   }catch{}
  }
  throw error;
 }
 if(action==='catalog'&&!partnerEnrollment){catalog=result;queueMicrotask(paymentChoice);}
 return result;
};

function paymentChoice(){
 const select=document.getElementById('mat-curso-select');
 if(!select)return;
 select.addEventListener('change',drawChoice);
 drawChoice();
}
function drawChoice(){
 const select=document.getElementById('mat-curso-select'),course=selectedSingleExam();
 const cfg=catalog?.ejaConditions;
 let box=document.getElementById('eja-registration-payments');
 if(!box){
  box=E('section');box.id='eja-registration-payments';box.className='se7-eja-panel';
  select.parentElement.after(box);
 }
 const changed=paymentCourseId!==select.value;
 paymentCourseId=select.value;
 if(changed||paymentSelection?.revision!==cfg?.revision)paymentSelection=null;
 box.replaceChildren();
 box.hidden=!course||(!cfg?.active&&course.ejaMode!=='prova-unica');
 if(box.hidden)return;
 box.append(E('h3','Forma de pagamento'));
 if(!cfg?.active){box.append(E('p','Condições de pagamento indisponíveis. Consulte a equipe SE7.'));return;}
 const summary=E('p',paymentSelection?.label||'Escolha e confirme uma opção para continuar a matrícula.');
 summary.setAttribute('role','status');
 const open=E('button',paymentSelection?'Alterar forma de pagamento':'Escolher forma de pagamento');
 open.id='eja-payment-open';open.type='button';open.className='se7-eja-button';
 open.onclick=()=>openPaymentDialog(course,cfg,open,summary);
 box.append(summary,open);
 if(changed)open.click();
}

function openPaymentDialog(course,cfg,opener,summary){
 if(document.getElementById('eja-payment-dialog'))return;
 const dialog=E('dialog');dialog.id='eja-payment-dialog';dialog.className='se7-eja-panel se7-enrollment-payment-dialog';
 dialog.setAttribute('aria-labelledby','eja-payment-title');
 const form=E('form');
 const title=E('h3','Forma de pagamento');title.id='eja-payment-title';
 const heading=E('div');
 heading.append(E('p','EJA Prova Única'),title);
 const close=E('button','×');close.type='button';close.className='se7-enrollment-payment-close';
 close.setAttribute('aria-label','Fechar opções de pagamento');close.onclick=()=>dialog.close();
 const header=E('div');header.className='se7-enrollment-payment-header';header.append(heading,close);
 form.append(header);
 const modes=[
  ['pix','Pix à vista',cfg.cashCents,'Pagamento único'],
  ['cash','Boleto à vista',cfg.cashCents,'Pagamento único'],
  ['boleto','Boleto parcelado',cfg.boletoCents??cfg.installmentCents,'2 parcelas de '+money((cfg.boletoCents??cfg.installmentCents)/2)],
  ['card','Cartão de crédito',cfg.installmentCents,'Em até 2 vezes']
 ];
 const options=E('fieldset');
 options.className='se7-enrollment-payment-options';
 options.setAttribute('aria-label','Opções de pagamento');
 for(const [mode,name,cents,detail] of modes){
  const label=E('label'),radio=E('input'),description=E('span'),price=E('strong',money(cents));
  radio.type='radio';radio.name='eja-payment-mode';radio.value=mode;radio.required=true;
  radio.checked=paymentSelection?.mode===mode;
  description.append(E('strong',name),E('small',detail));
  label.className='se7-enrollment-payment-card';
  price.className='se7-enrollment-payment-price';
  label.append(radio,description,price);options.append(label);
 }
 form.append(options);
 const parts=E('select');parts.name='eja-card-parts';parts.setAttribute('aria-label','Parcelas no cartão');
 parts.add(new Option('2 vezes no cartão',2));parts.add(new Option('1 vez no cartão',1));
 parts.value=String(paymentSelection?.installments||2);
 parts.hidden=paymentSelection?.mode!=='card';
 form.onchange=()=>{parts.hidden=form.elements['eja-payment-mode'].value!=='card';};
 const terms=E('p','O primeiro boleto vence dois dias após a matrícula. No parcelamento por boleto, a segunda parcela vence dois dias após a conclusão da primeira tentativa da prova.');
 const conditions=E('details');
 conditions.className='se7-enrollment-payment-conditions';
 conditions.append(E('summary','Prazos de vencimento do boleto'),terms);
 const label=E('label'),accept=E('input');
 accept.type='checkbox';accept.required=true;accept.checked=Boolean(paymentSelection);
 label.className='se7-enrollment-payment-accept';label.append(accept,E('span','Li e concordo com os valores e condições apresentados.'));
 const confirm=E('button','Confirmar forma de pagamento');confirm.type='submit';confirm.className='se7-eja-button';
 form.append(parts,conditions,label,confirm);
 form.onsubmit=event=>{
  event.preventDefault();
  if(!form.reportValidity())return;
  if(selectedSingleExam()?.id!==course.id||catalog.ejaConditions?.revision!==cfg.revision){dialog.close();drawChoice();return;}
  const mode=form.elements['eja-payment-mode'].value;
  const [,name,cents,detail]=modes.find(item=>item[0]===mode);
  const installments=Number(parts.value);
  const paymentDetail=mode==='card'?(installments===1?'1 vez no cartão':'2 vezes no cartão'):mode==='boleto'?detail:'';
  paymentSelection={courseId:course.id,revision:cfg.revision,mode,installments,label:name+' · '+money(cents)+(paymentDetail?' · '+paymentDetail:'')};
  summary.textContent=paymentSelection.label;
  opener.textContent='Alterar forma de pagamento';
  dialog.close();
 };
 dialog.addEventListener('close',()=>{dialog.remove();if(opener.isConnected)opener.focus();},{once:true});
 dialog.append(form);document.body.append(dialog);dialog.showModal();
}
function buttons(label,fn){const b=E('button',label);b.type='button';b.className='se7-eja-button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;const text=b.textContent;b.textContent='Aguarde…';try{await fn();}catch(e){showError(e.message);}finally{b.disabled=false;b.textContent=text;}};return b;}
function showError(message){const box=document.getElementById('bloco-acoes-eja');if(!box)return;let p=box.querySelector('[role=status]');if(!p){p=E('p');p.setAttribute('role','status');box.append(p);}p.textContent=message;}
function preview(){return window.SE7Preview?.active===true;}
function billing(term){if(billingFlights.has(term))return billingFlights.get(term);const work=(async()=>{for(let i=0;i<3;i++){const r=await api('eja-billing-process',{term});if(r.state!=='pending')break;}})().finally(()=>billingFlights.delete(term));billingFlights.set(term,work);return work;}
async function load(){const box=document.getElementById('bloco-acoes-eja');if(!box)return;if(box.dataset.se7Managed==='loading'){box.replaceChildren(E('p','Consultando sua situação EJA…'));}if(!window.SE7AdminPortal?.active&&!firebase.auth().currentUser){box.hidden=false;box.dataset.se7Managed='loading';return;}try{current=await api('eja-status',preview()?{studentId:typeof alunoLogado!=='undefined'?alunoLogado?.id:''}:{});render(box);if(!preview()&&!resumed&&current.jobs?.first?.state==='pending'){resumed=true;void billing(1).then(load).catch(()=>load());}if(!preview()&&current.attempt?.state==='finished'&&current.jobs?.second?.state==='pending')void billing(2).then(load).catch(()=>{});}catch(e){box.hidden=false;box.className='se7-eja-study-card bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-4 rounded-2xl shadow-lg space-y-3';box.replaceChildren(E('h4','Ambiente de Estudo e Avaliação — EJA'),E('p','Não foi possível consultar a apostila e a prova agora. Seus dados permanecem preservados.'),buttons('Tentar novamente',load));box.dataset.se7Managed='true';}}
const singleExamZone = 'America/Sao_Paulo';
const singleExamTime = new Intl.DateTimeFormat('pt-BR', {
 timeZone:singleExamZone,hour:'2-digit',minute:'2-digit',hourCycle:'h23'
});
function singleExamTimestamp(value) {
 return Date.parse(/^\d{4}-\d{2}-\d{2}T\d\d:\d\d(?::\d\d)?$/.test(value||'') ? value+'-03:00' : value);
}
function singleExamIcon(name) {
 const icon=E('i');
 icon.className='fa-solid fa-'+name;
 icon.setAttribute('aria-hidden','true');
 return icon;
}
function singleExamLink(label,url) {
 const link=E('a',label);
 link.className='se7-pu-action';
 link.href=url;
 link.target='_blank';
 link.rel='noopener noreferrer';
 return link;
}
function appendSingleExamFinance(box,status) {
 const contract=status.contract;
 if(!contract&&!status.reschedulePaymentUrl)return;
 const info=E('details');
 info.className='se7-pu-finance';
 info.append(E('summary','Detalhes do pagamento'));
 if(contract){
  const mode={cash:'à vista',boleto:'duas parcelas no boleto',card:'cartão em '+contract.cardInstallments+' vez(es)'}[contract.paymentMode];
  info.append(E('p','Total contratado: '+money(contract.totalCents)+(mode?' • '+mode:'')));
  if(contract.secondCents){
   info.append(E('p',contract.secondDueDate?'Segunda parcela: '+money(contract.secondCents)+' • vencimento '+br(contract.secondDueDate)
    :'Segunda parcela: '+money(contract.secondCents)+' • aguardando conclusão da prova, sem vencimento definido.'));
  }
 }
 if(!status.materialAllowed&&status.paymentUrl)info.append(singleExamLink(contract?.paymentMode==='card'?'Pagar com cartão no Asaas':'Abrir primeiro boleto / pagamento',status.paymentUrl));
 if(status.secondPaymentUrl)info.append(singleExamLink('Abrir segundo boleto',status.secondPaymentUrl));
 if(status.jobs?.first?.state==='pending')info.append(E('p','Sua cobrança está sendo preparada.'));
 if(status.jobs?.first?.state==='review')info.append(E('p','A emissão está aguardando conferência da instituição. Sua matrícula permanece registrada.'));
 if(contract?.paymentState!=='confirmed'&&contract)info.append(buttons('Verificar confirmação do pagamento',async()=>{await api('eja-payment-sync');await load();}));
 box.append(info);
}
function renderSingleExam(box,status) {
 box.dataset.se7Managed='true';
 box.className='se7-pu-home';
 box.hidden=false;
 const card=E('section'),head=E('h2'),body=E('div'),actions=E('div');
 card.className='se7-pu-exam';
 head.className='se7-pu-exam-heading';
 body.className='se7-pu-exam-body';
 actions.className='se7-pu-actions';
 const exam=status.scheduling?.exam||status.exam;
 const date=exam?.date||exam?.dataInicio?.slice(0,10);
 const start=singleExamTimestamp(exam?.startAt||exam?.dataInicio);
 const cutoff=singleExamTimestamp(exam?.cutoffAt||exam?.dataFim);
 const now=Date.parse(status.serverNow)||Date.now();
 const paid=status.materialAllowed===true;
 const pending=Boolean(status.contract&&status.contract.paymentState!=='confirmed');
 const attempt=status.attempt;
 const fee=status.scheduling?.fee;
 const waiver=status.scheduling?.waiverPending===true;
 let title='Agendamento disponível',tone='ready',symbol='calendar-days';
 const addAction=(label,fn,disabled=false)=>{
  const button=buttons(label,fn);
  button.className='se7-pu-action';
  button.disabled=disabled;
  actions.append(button);
 };
 if(!status.isEja){
  title='Situação indisponível';
  tone='pending';
  body.append(E('p','Atualize os dados para consultar a prova e a apostila.'));
  addAction('Tentar novamente',load);
 }else if(waiver){
  title='Agendamento liberado';
  body.append(E('h3','Nova prova sem taxa'),E('p','Escolha uma data para fazer a avaliação com isenção de R$ 30,00.'));
  if(attempt?.state==='finished')body.append(E('p','Resultado anterior • nota '+attempt.grade.toFixed(1)+' • Reprovado(a)'));
  addAction('Agendar nova prova',scheduleExam,preview()||(!status.legacy&&!status.schedulingAllowed));
 }else if(attempt?.state==='finished'){
  clearInterval(clock);
  title='Prova concluída';
  symbol='clipboard-check';
  body.append(E('h3','Nota '+attempt.grade.toFixed(1)),E('p',attempt.approved?'Aprovado(a)':'Reprovado(a)'));
 }else if(pending && !date && !attempt){
  title='Aguardando pagamento';
  tone='pending';
  symbol='wallet';
  body.append(E('h3','Matrícula registrada'),E('p','Após confirmar o pagamento, você poderá agendar a prova.'));
  addAction('Ver financeiro',()=>mudarAba('financeiro'));
 }else if(status.scheduling?.missed){
  title='Reagendamento da prova';
  tone='pending';
  body.append(E('p','Você não iniciou a prova na data agendada.'));
  if(date)body.append(E('p','Data anterior: '+br(date)+'.'));
  if(fee?.state==='confirmed'){
   body.append(E('p','Taxa confirmada. Escolha uma nova data a partir de '+br(status.scheduling.minDate)+'.'));
   addAction('Reagendar prova',scheduleExam,preview()||!paid);
  }else{
   body.append(E('p','O reagendamento exige taxa de R$ 30,00.'));
   if(status.reschedulePaymentUrl){
    actions.append(singleExamLink('Pagar taxa de reagendamento no Asaas',status.reschedulePaymentUrl));
    addAction('Consultar pagamento da taxa',async()=>{await api('eja-reschedule-sync');await load();});
   }
   addAction('Reagendar prova — pagar taxa',requestReschedule,preview()||!paid);
  }
 }else if(date||attempt){
  title=attempt?'Prova em andamento':'Prova agendada';
  if(date&&/^\d{4}-\d{2}-\d{2}$/.test(date)){
   const day=new Date(date+'T12:00:00Z'),dateLabel=E('time'),month=E('span'),dayNumber=E('strong');
   dateLabel.dateTime=date;
   month.textContent=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',month:'short'}).format(day).replace('.','').toUpperCase()+' '+date.slice(0,4);
   dayNumber.textContent=date.slice(-2);
   dateLabel.append(month,dayNumber);
   const dateRow=E('div'),hours=E('div');
   dateRow.className='se7-pu-appointment';
   const weekday=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',weekday:'long'}).format(day);
   hours.append(E('h3',weekday.charAt(0).toUpperCase()+weekday.slice(1)));
   if(Number.isFinite(start)&&Number.isFinite(cutoff)){
    hours.append(E('strong',singleExamTime.format(start).replace(':00','h')+' às '+singleExamTime.format(cutoff).replace(':00','h')),E('p','Horário de Brasília'));
   }
   dateRow.append(dateLabel,hours);
   body.append(dateRow);
  }
  const early=now<start,late=now>=cutoff;
  if(!attempt&&early&&Number.isFinite(start)){
   const hint=E('p','O acesso abre às '+singleExamTime.format(start)+' no dia da prova.');
   hint.className='se7-pu-appointment-hint';
   hint.prepend(singleExamIcon('clock'));
   body.append(hint);
  }else if(attempt||!late){
   addAction(attempt?'Retomar prova':'Iniciar prova',iniciarEjaComOrientacoes,preview()||!paid||(!attempt&&(!Number.isFinite(start)||!Number.isFinite(cutoff))));
  }
  if(status.scheduling?.proposal&&!attempt){
   body.append(E('p','Nova data sugerida pela secretaria: '+br(status.scheduling.proposal.date)+'.'));
   addAction('Conferir nova data',scheduleExam,preview()||!paid);
  }
  if(pending)body.append(E('p','Aguarde a confirmação do pagamento para acessar a prova.'));
 }else{
  body.append(E('h3','Escolha a data da sua prova'),E('p','Agende pelo aplicativo para realizar a avaliação online.'));
  addAction('Agendar prova',scheduleExam,!paid||preview());
 }
 head.append(E('span',title),singleExamIcon(symbol));
 card.dataset.tone=tone;
 card.append(head,body);
 if(actions.childElementCount) card.append(actions);
 box.replaceChildren(card);
 if(!status.isEja)return;
 appendSingleExamFinance(box,status);
 const quick=E('section');
 quick.className='se7-pu-quick';
 quick.append(E('h2','Acesso rápido'));
 const material=E(paid?'button':'div');
 if(paid){
  material.type='button';
  material.onclick=async()=>{
   if(material.disabled)return;
   material.disabled=true;
   try{await openMaterial();}catch(error){showError(error.message);}
   finally{material.disabled=false;}
  };
 }
 material.className='se7-pu-material';
 material.replaceChildren();
 const materialIcon=singleExamIcon('book-open'),copy=E('span');
 copy.append(E('strong','Apostila'),E('small',paid?'Material de estudo':pending?'Libera após a confirmação do pagamento':'Apostila ainda não liberada'));
 material.append(materialIcon,copy,singleExamIcon(paid?'chevron-right':'lock'));
 quick.append(material);
 box.append(quick);
 if(preview()) body.append(E('p','Visualização administrativa. Pagamentos, agendamentos e envios estão desativados aqui.'));
}
function render(box){if(document.body.classList.contains('se7-single-exam-portal'))return renderSingleExam(box,current);box.dataset.se7Managed='true';box.className='se7-eja-study-card bg-gradient-to-br from-emerald-600 to-teal-700 text-white p-4 rounded-2xl shadow-lg space-y-3';const header=E('div'),heading=E('div'),badge=E('span','Modalidade EJA • Supletivo'),title=E('h4','Ambiente de Estudo e Avaliação'),iconBox=E('div'),icon=E('i');header.className='flex items-center justify-between';heading.className='space-y-0.5';badge.className='text-[9px] uppercase tracking-wider bg-white/20 px-2 py-0.5 rounded-full font-bold';title.className='font-bold text-sm';iconBox.className='w-10 h-10 bg-white/10 rounded-xl flex items-center justify-center text-xl text-emerald-200 shrink-0';icon.className='fa-solid fa-book-open';icon.setAttribute('aria-hidden','true');iconBox.append(icon);heading.append(badge,title);header.append(heading,iconBox);box.replaceChildren(header);const details=E('div');details.className='se7-eja-study-details bg-white/10 backdrop-blur-sm p-3 rounded-xl border border-white/20 text-xs space-y-1';const caption=E('p','Agendamento da Prova Online');caption.className='font-bold text-emerald-200';details.append(caption);box.append(details);if(!current.isEja){box.hidden=false;details.append(E('p','Não foi possível reconhecer sua modalidade EJA nesta consulta. Atualize os dados ou procure a secretaria.'));box.append(buttons('Verificar acesso à apostila e à prova',load));return;}box.hidden=false;const state=current.contract,paid=current.materialAllowed;if(state){details.append(E('p','Pagamento: '+(state.paymentState==='confirmed'?'primeiro pagamento confirmado':'aguardando confirmação do primeiro pagamento')),E('p','Total contratado: '+money(state.totalCents)+' • '+({cash:'à vista',boleto:'duas parcelas no boleto',card:'cartão em '+state.cardInstallments+' vez(es)'})[state.paymentMode]));if(state.secondCents)details.append(E('p',state.secondDueDate?'Segunda parcela: '+money(state.secondCents)+' • vencimento '+br(state.secondDueDate):'Segunda parcela: '+money(state.secondCents)+' • aguardando conclusão da prova, sem vencimento definido.'));if(current.jobs?.first?.state==='pending')details.append(E('p','Sua cobrança está sendo preparada.'));if(current.jobs?.first?.state==='review')details.append(E('p','A emissão está aguardando conferência da instituição. Sua matrícula permanece registrada.'));}
const actions=E('div');actions.className='se7-eja-actions se7-eja-study-actions';for(const [url,label]of [[!paid?current.paymentUrl:'',state?.paymentMode==='card'?'Pagar com cartão no Asaas':'Abrir primeiro boleto / pagamento'],[current.secondPaymentUrl,'Abrir segundo boleto']])if(url){const link=E('a',label);link.href=url;link.target='_blank';link.rel='noopener noreferrer';link.className='se7-eja-button';actions.append(link);}const material=buttons('Abrir apostila',openMaterial);material.disabled=!paid;material.classList.add('se7-eja-study-material');actions.append(material);if(!current.legacy&&!paid)actions.append(buttons('Verificar confirmação do pagamento',async()=>{await api('eja-payment-sync');await load();}));
if(current.scheduling?.waiverPending){details.append(E('p','Nova prova liberada com isenção de R$ 30,00. Escolha a data pelo aplicativo.'));const schedule=buttons('Agendar nova prova',scheduleExam);schedule.disabled=preview()||(!current.legacy&&!current.schedulingAllowed);actions.append(schedule);if(current.attempt?.state==='finished')details.append(E('p','Resultado anterior • nota '+current.attempt.grade.toFixed(1)+' • REPROVADO(A)'));}else if(current.attempt?.state==='finished'){const r=current.attempt;clearInterval(clock);details.append(E('p','Prova concluída • nota '+r.grade.toFixed(1)+' • '+(r.approved?'APROVADO(A)':'REPROVADO(A)')));}else{const exam=current.exam,date=exam?.date||exam?.dataInicio?.slice(0,10);if(date)details.append(E('p','Prova agendada: '+br(date)+' • das 08h às 20h. Tolerância até 20h20 apenas para quem já iniciou.'));if(!current.legacy||current.scheduling){const missed=current.scheduling?.missed,fee=current.scheduling?.fee;if(missed){details.append(E('p','Você não iniciou a prova na data agendada. O reagendamento exige taxa de R$ 30,00.'));if(fee?.state==='confirmed')details.append(E('p','Taxa confirmada. Escolha uma nova data a partir de '+br(current.scheduling.minDate)+'.'));else if(current.reschedulePaymentUrl){const link=E('a','Pagar taxa de reagendamento no Asaas');link.href=current.reschedulePaymentUrl;link.target='_blank';link.rel='noopener noreferrer;';link.className='se7-eja-button';details.append(link,buttons('Consultar pagamento da taxa',async()=>{await api('eja-reschedule-sync');await load();}));}}if(current.scheduling?.proposal)details.append(E('p','Nova data sugerida pela secretaria: '+br(current.scheduling.proposal.date)+'. Confirme no agendamento para que ela seja efetivada.'));}const now=Date.parse(current.serverNow)||Date.now();let nextButton;
if(current.scheduling?.missed){nextButton=buttons(current.scheduling?.fee?.state==='confirmed'?'Reagendar prova':'Reagendar prova — pagar taxa',current.scheduling?.fee?.state==='confirmed'?scheduleExam:requestReschedule);nextButton.disabled=preview()||!paid;}
else if(date||current.attempt){nextButton=buttons(current.attempt?'Retomar prova':'Iniciar prova',iniciarEjaComOrientacoes);const early=now<Date.parse(exam?.startAt||exam?.dataInicio);const late=now>=Date.parse(exam?.cutoffAt||exam?.dataFim);nextButton.disabled=preview()||!paid||!exam||(!current.attempt&&(early||late));}
else{nextButton=buttons('Agendar prova',scheduleExam);nextButton.disabled=!paid||preview();}
actions.append(nextButton);}if(current.attempt?.state==='finished'&&!current.scheduling?.waiverPending){const status=buttons('Prova concluída',()=>{});status.disabled=true;actions.append(status);}box.append(actions);if(preview())details.append(E('p','Visualização administrativa. Pagamentos, agendamentos e envios estão desativados aqui.'));}
async function openMaterial(){const result=await api('eja-material',preview()?{studentId:alunoLogado.id}:{});const original=String(result?.url||'').trim();if(!/^https:\/\//i.test(original))throw Error('Apostila indisponível. Procure a secretaria.');const d=modal('Apostila de estudo — EJA'),frame=E('iframe');d.classList.add('se7-eja-material-dialog');d.style.cssText='width:min(980px,98vw);max-width:98vw;height:94dvh;max-height:94dvh;padding:10px;overflow:hidden;display:flex;flex-direction:column;gap:8px';const heading=d.querySelector('header');if(heading)heading.remove();let url=original;const drive=original.match(/drive\.google\.com\/(?:file\/d\/([^/?#]+)|open\?id=([^&#]+))/i);if(drive){const id=drive[1]||drive[2];url='https://drive.google.com/file/d/'+encodeURIComponent(id)+'/preview';}else if(url.includes('drive.google.com')&&url.includes('/view'))url=url.replace(/\/view.*$/,'/preview');const bar=E('div');bar.className='se7-eja-material-toolbar';bar.style.cssText='display:flex;flex-wrap:nowrap;gap:8px;align-items:center;justify-content:flex-end;padding:5px 3px;background:transparent;color:#fff;flex-shrink:0';const download=E('a','⬇ Baixar apostila');download.className='se7-eja-button';download.style.cssText='display:inline-flex;align-items:center;justify-content:center;padding:10px 14px;border-radius:10px;background:#1658df;color:white;font-weight:700;text-decoration:none';download.href=drive?'https://drive.google.com/uc?export=download&id='+encodeURIComponent(drive[1]||drive[2]):original;download.target='_blank';download.rel='noopener noreferrer';download.setAttribute('download','Apostila_EJA.pdf');download.setAttribute('aria-label','Baixar apostila EJA em PDF');const close=buttons('Fechar',()=>d.close());close.className='se7-eja-button';close.style.cssText='display:inline-flex;align-items:center;justify-content:center;padding:10px 14px;border-radius:10px;background:#1658df;color:white;font-weight:700;border:0;cursor:pointer';bar.append(download,close);frame.src=url;frame.title='Visualização da apostila EJA';frame.className='se7-eja-material';const viewer=E('div');viewer.style.cssText='position:relative;flex:1;min-height:0;overflow:hidden;border-radius:8px';frame.style.cssText='width:100%;height:100%;border:0';viewer.append(frame);if(drive){const guard=E('div');guard.setAttribute('aria-hidden','true');guard.title='Acesse o download pelo botão Baixar apostila';guard.style.cssText='position:absolute;right:0;top:0;width:68px;height:76px;z-index:2;background:#0b213a;opacity:0.02;pointer-events:auto';viewer.append(guard);}d.append(bar,viewer);}
function modal(title){const d=E('dialog');d.className='se7-eja-dialog';const h=E('header'),close=buttons('Fechar',async()=>d.close());h.append(E('h2',title),close);d.append(h);d.onclose=()=>d.remove();document.body.append(d);d.showModal();return d;}
function requestReschedule(){const d=modal('Reagendamento da prova'),p=E('p','Para reagendar a prova não realizada, será cobrada uma taxa fixa de R$ 30,00. Após a confirmação do pagamento, você poderá escolher uma nova data a partir do dia seguinte.');const accept=E('input');accept.type='checkbox';const label=E('label');label.className='se7-eja-payment-option';label.append(accept,E('span','Li e concordo com a taxa de R$ 30,00.'));const msg=E('p');msg.setAttribute('role','status');const submit=E('button','Gerar / consultar cobrança de R$ 30,00');submit.type='button';submit.className='se7-eja-button';submit.onclick=async()=>{if(submit.disabled)return;if(!accept.checked){msg.textContent='Confirme que concorda com a taxa.';return;}submit.disabled=true;submit.textContent='Aguarde…';try{if(!current.scheduling?.fee)await api('eja-reschedule-request',{acceptFee:true});for(let i=0;i<3;i++){const r=await api('eja-reschedule-process');if(r.state==='review')throw Error(r.message||'A cobrança exige conferência no financeiro.');if(r.state!=='pending')break;}d.close();await load();}catch(e){msg.textContent=e.message;}finally{submit.disabled=false;submit.textContent='Gerar / consultar cobrança de R$ 30,00';}};d.append(p,label,msg,submit);}
function scheduleExam(){const d=modal('Agendar prova EJA'),f=E('form'),input=E('input');input.type='date';input.required=true;input.min=current.scheduling?.minDate||current.contract?.earliestExamDate||'';input.value=current.scheduling?.waiverPending?'':current.scheduling?.proposal?.date||(current.scheduling?.missed?'':current.exam?.date)||'';if(current.scheduling?.proposal&&!current.scheduling.missed&&!current.scheduling.waiverPending)input.readOnly=true;const l=E('label','Data da prova');l.append(input);const message=E('p');message.setAttribute('role','status');const save=E('button','Confirmar agendamento');save.type='submit';save.className='se7-eja-button';f.append(E('p','Sua prova poderá ser realizada a partir de '+br(input.min)+'. O horário será das 08h às 20h, no horário de Brasília.'),l,message,save);f.onsubmit=async e=>{e.preventDefault();if(save.disabled)return;save.disabled=true;save.textContent='Salvando…';try{await api('eja-schedule',{date:input.value});d.close();await load();const done=modal('Prova agendada com sucesso');done.append(E('p','Sua avaliação foi confirmada para '+br(input.value)+', das 08h às 20h.'));}catch(err){message.textContent=err.message;}finally{save.disabled=false;save.textContent='Confirmar agendamento';}};d.append(f);}
const journalKey=()=>attempt?'se7-eja-answers:'+(window.SE7AdminPortal?.active?'admin:'+alunoLogado?.id:firebase.auth().currentUser?.uid)+':'+attempt.startedAt:'';
function remember(){try{sessionStorage.setItem(journalKey(),JSON.stringify({answers,sequence}));}catch{}}
async function flush(){if(flight){await flight;if(dirty)return flush();return;}if(!dirty)return;dirty=false;const snapshot=Object.fromEntries(Object.entries(answers).filter(([key])=>{const q=attempt?.questions?.[Number(key)];return q&&!(attempt.enviadas||[]).includes(q.disciplinaId||'legado');})),seq=++sequence;remember();flight=api('eja-exam-save',{answers:snapshot,sequence:seq});try{await flight;const label=document.getElementById('eja-save-status');if(label)label.textContent='Respostas salvas.';}catch(e){dirty=true;const label=document.getElementById('eja-save-status');if(label)label.textContent='Respostas ainda não confirmadas. Confira sua conexão.';throw e;}finally{flight=null;}}
const regrasEjaPadrao="INSTRUÇÕES GERAIS DA AVALIAÇÃO EJA\n\n1. DATA E HORÁRIO\nA avaliação ocorrerá exclusivamente na data agendada, das 08h às 20h (horário de Brasília). Quem iniciar antes das 20h terá tolerância até as 20h20 para concluir. Não é permitido iniciar uma nova tentativa após as 20h.\n\n2. ORGANIZAÇÃO DA AVALIAÇÃO\nA prova é dividida por disciplinas. Cada disciplina contém cinco questões de múltipla escolha, com cinco alternativas e uma única resposta correta. Todas as disciplinas deverão ser realizadas no mesmo dia do agendamento.\n\n3. RESPOSTAS E ENVIO\nA ordem das disciplinas, questões e alternativas é definida individualmente ao iniciar a prova e permanece fixa até a conclusão. Responda às cinco questões e clique em “Enviar disciplina”. Após o envio, ela será marcada como concluída e não poderá ser editada.\n\n4. SALVAMENTO E CONEXÃO\nAs respostas são salvas durante a prova. Se a conexão cair, retorne ao aplicativo para continuar dentro do prazo. Observe a confirmação do salvamento: respostas ainda não sincronizadas não podem ser consideradas recebidas.\n\n5. CRITÉRIOS DE APROVAÇÃO\nA aprovação exige pelo menos 50% de acertos no total e pelo menos um acerto em cada disciplina. Zerar qualquer disciplina causa reprovação, mesmo que a nota geral seja igual ou superior a 5,0.\n\n6. ENCERRAMENTO E REAGENDAMENTO\nAo concluir a última disciplina, o sistema corrige automaticamente a avaliação. Às 20h20, uma tentativa em andamento será encerrada com as respostas registradas. Quem não iniciar a prova na data agendada deverá pagar a taxa de reagendamento de R$ 30,00, mediante cobrança pelo Asaas e confirmação do pagamento, para escolher nova data.\n\n7. RESULTADO\nO resultado e a nota geral serão apresentados após a correção. A aprovação não significa emissão imediata do diploma: a emissão depende das demais exigências acadêmicas, financeiras e documentais da instituição.";
async function iniciarEjaComOrientacoes(){if(preview())return;if(current?.attempt?.state==='in_progress')return openExam();const d=modal('Instruções gerais da prova EJA');d.classList.add('se7-eja-rules-modal');d.style.cssText='background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:16px;max-width:min(94vw,680px);max-height:90dvh;overflow:auto;padding:18px';const content=E('div',current?.instrucoesProva?.trim()||regrasEjaPadrao);content.style.cssText='white-space:pre-wrap;line-height:1.6;max-height:55dvh;overflow-y:auto;padding:14px;border-radius:10px;background:#17243b;color:#f8fafc';const label=E('label');label.style.cssText='display:flex;gap:10px;align-items:flex-start;padding:14px 0';const check=E('input');check.type='checkbox';check.style.cssText='width:18px;height:18px;flex-shrink:0';label.append(check,E('span','Li e estou ciente das instruções e regras da Avaliação Online EJA.'));const action=E('button','Estou ciente e iniciar avaliação');action.type='button';action.className='se7-eja-button';action.disabled=true;check.onchange=()=>{action.disabled=!check.checked;};const status=E('p');status.setAttribute('role','status');action.onclick=async()=>{if(!check.checked||action.disabled)return;action.disabled=true;action.textContent='Verificando agendamento…';try{await openExam();d.close();}catch(err){status.textContent='Não foi possível iniciar a prova: '+(err?.message||'erro desconhecido')+'. Confira o agendamento e tente novamente.';action.disabled=false;action.textContent='Estou ciente e iniciar avaliação';}};d.append(content,label,status,action);}
async function openExam(){if(preview())return;const r=await api('eja-exam-start');attempt=r.attempt;answers={...attempt.answers};sequence=attempt.sequence||0;offset=Date.parse(r.serverNow)-Date.now();const d=modal('Avaliação online — EJA');d.id='se7-eja-attempt';d.oncancel=e=>{e.preventDefault();void closeAttempt(d);};d.querySelector('header button').onclick=()=>closeAttempt(d);const timer=E('div');timer.id='eja-exam-clock';timer.setAttribute('role','timer');timer.className='se7-eja-clock';const saveStatus=E('p','Respostas salvas.');saveStatus.id='eja-save-status';const body=E('div');body.className='se7-eja-question-list';const style=E('style');style.textContent=`
#se7-eja-attempt{width:min(94vw,920px);max-width:920px;max-height:92dvh;background:linear-gradient(155deg,#102740,#061b32);color:#f8fafc;border:1px solid #1d83ba;border-radius:18px;padding:22px;box-shadow:0 22px 75px #020d20aa}
#se7-eja-attempt header{border-bottom:1px solid #255071;padding-bottom:15px;margin-bottom:15px}
#se7-eja-attempt header h2{font-size:clamp(20px,2.6vw,28px);color:#fff}
#se7-eja-attempt .se7-eja-clock{background:#0b2948;border:1px solid #1d5d85;border-radius:13px;padding:15px 19px;display:flex;flex-wrap:wrap;align-items:center;gap:14px;color:#eaf7ff;margin-bottom:15px}
#se7-eja-attempt .se7-eja-clock .se7-eja-digits{color:#3bd0ff;font-weight:800;font-size:clamp(25px,4vw,38px);letter-spacing:1px;font-variant-numeric:tabular-nums}
#se7-eja-attempt .se7-eja-clock .se7-eja-clock-icon{font-size:28px;color:#38c9ff}
#se7-eja-attempt .se7-eja-clock .se7-eja-grace-label{background:#173e60;border-radius:9px;padding:8px 13px;color:#c9e9fa}
#se7-eja-attempt .se7-eja-clock.se7-eja-warning{border-color:#f5a524;background:#47311d}
#se7-eja-attempt .se7-eja-clock.se7-eja-warning .se7-eja-digits{color:#ffcc67}
#se7-eja-attempt .se7-eja-question-list>h3{color:#eff8ff;border-bottom:1px solid #1c567d;padding:7px 0 12px;margin:12px 0}
#se7-eja-attempt .se7-eja-dashboard{background:linear-gradient(145deg,#112b49,#10243d);border:1px solid #2d5879;border-radius:16px;padding:17px;margin-bottom:18px;display:grid;gap:15px}
#se7-eja-attempt .se7-eja-dashboard-top{display:flex;align-items:center;justify-content:space-between;gap:12px}
#se7-eja-attempt .se7-eja-dashboard-eyebrow{font-size:10px;letter-spacing:.08em;color:#7dd3fc;font-weight:700}
#se7-eja-attempt .se7-eja-dashboard-top h3{font-size:clamp(19px,3.6vw,25px);font-weight:800;color:white;margin:5px 0}
#se7-eja-attempt .se7-eja-dashboard-top p{font-size:12px;color:#bfd5e7}
#se7-eja-attempt .se7-eja-dashboard-cap{flex:none;display:grid;place-items:center;width:48px;height:48px;border-radius:12px;background:#193e5d;font-size:28px}
#se7-eja-attempt .se7-eja-dashboard-stats{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:9px}
#se7-eja-attempt .se7-eja-dashboard-stat{background:#183654;border:1px solid #294968;padding:14px 5px;border-radius:11px;text-align:center;display:grid;gap:4px;min-width:0}
#se7-eja-attempt .se7-eja-dashboard-stat strong{font-size:clamp(20px,4vw,28px);line-height:1.2;color:white;font-weight:800;font-variant-numeric:tabular-nums}
#se7-eja-attempt .se7-eja-dashboard-stat span{font-size:11px;color:#c9dcec}
#se7-eja-attempt .se7-eja-dashboard-progress-head{display:flex;justify-content:space-between;gap:10px;font-size:12px;color:#e4f2ff}
#se7-eja-attempt .se7-eja-dashboard-progress-head span{color:#7dd3fc;font-weight:700}
#se7-eja-attempt .se7-eja-dashboard-track{height:9px;background:#294b68;border-radius:20px;overflow:hidden}
#se7-eja-attempt .se7-eja-dashboard-track span{display:block;height:100%;background-color:#38bdf8;background-image:repeating-linear-gradient(115deg,rgba(255,255,255,.32) 0px,rgba(255,255,255,.32) 9px,rgba(255,255,255,.04) 9px,rgba(255,255,255,.04) 18px);background-size:40px 40px;animation:se7-eja-stripes 1.3s linear infinite;border-radius:20px;transition:width .2s}
@keyframes se7-eja-stripes{to{background-position:40px 0}}
@media(prefers-reduced-motion:reduce){#se7-eja-attempt .se7-eja-dashboard-track span{animation:none}}
#se7-eja-attempt .se7-eja-dashboard-section-title{font-size:16px;font-weight:800;margin:14px 0 8px;color:white}
#se7-eja-attempt .se7-eja-dashboard-subject{background:linear-gradient(100deg,#152f4e,#132945);border-color:#2a5374;padding:12px 14px;gap:12px}
#se7-eja-attempt .se7-eja-dashboard-subject-icon{display:grid;place-items:center;flex:none;width:43px;height:43px;border:1px solid;border-radius:11px;font-size:25px}
#se7-eja-attempt .se7-eja-dashboard-subject-info{display:grid;align-content:center;justify-items:start;min-width:0;flex:1;gap:5px}
#se7-eja-attempt .se7-eja-dashboard-subject-info .se7-eja-subject-label{font-size:14px;color:#f4faff;overflow-wrap:anywhere}
#se7-eja-attempt .se7-eja-dashboard-subject-status{font-size:11px;font-weight:600;display:inline-flex;align-items:center;gap:6px}
#se7-eja-attempt .se7-eja-dashboard-complete{color:#6ee7b7}
#se7-eja-attempt .se7-eja-dashboard-complete>span:first-child{font-size:11px;display:grid;place-items:center;width:15px;height:15px;border:1px solid #34d399;border-radius:50%}
#se7-eja-attempt .se7-eja-dashboard-hint{color:#b9d5e8;background:#133451;border-radius:10px;padding:12px;font-size:12px;line-height:1.5;margin:14px 0 5px}
@media(max-width:480px){#se7-eja-attempt .se7-eja-dashboard{padding:12px;gap:12px}#se7-eja-attempt .se7-eja-dashboard-stat{padding:11px 2px}#se7-eja-attempt .se7-eja-dashboard-stat span{font-size:10px}#se7-eja-attempt .se7-eja-dashboard-subject{padding:11px 9px}#se7-eja-attempt .se7-eja-dashboard-subject-icon{width:38px;height:38px}}
#se7-eja-attempt .se7-eja-subject-row{display:flex;align-items:center;gap:13px;width:100%;padding:14px 17px;margin:7px 0;background:linear-gradient(90deg,#084579,#0d355a);border:1px solid #1975af;border-radius:12px;color:white;text-align:left;font-size:15px;font-weight:700;cursor:pointer}
#se7-eja-attempt .se7-eja-subject-row:hover,#se7-eja-attempt .se7-eja-subject-row.se7-eja-active{background:linear-gradient(90deg,#0876bc,#075389);border-color:#2dd1ff}
#se7-eja-attempt .se7-eja-subject-row:disabled{opacity:1;cursor:default}
#se7-eja-attempt .se7-eja-subject-row .se7-eja-subject-label{flex:1}
#se7-eja-attempt .se7-eja-progress[hidden],#se7-eja-attempt .se7-eja-not-started[hidden]{display:none!important}
#se7-eja-attempt .se7-eja-progress{display:inline-flex;align-items:center;gap:6px;font-size:12px;font-weight:700;color:#fcd38b;white-space:nowrap}
#se7-eja-attempt .se7-eja-hourglass{display:inline-block;animation:se7-eja-turn 4s ease-in-out infinite;transform-origin:center}
@keyframes se7-eja-turn{0%,49.9%{transform:rotate(0deg)}100%{transform:rotate(360deg)}}
#se7-eja-attempt .se7-eja-not-started{display:inline-flex;align-items:center;gap:7px;color:#cbd5e1;font-size:12px;font-weight:700;white-space:nowrap}
#se7-eja-attempt .se7-eja-not-started-dot{width:9px;height:9px;border-radius:50%;background:#ef4444;animation:se7-eja-idle 4s steps(1,end) infinite}
@keyframes se7-eja-idle{0%,49.9%{background:#ef4444}50%,100%{background:#3b82f6}}
@media(prefers-reduced-motion:reduce){#se7-eja-attempt .se7-eja-hourglass,#se7-eja-attempt .se7-eja-not-started-dot{animation:none}}
#se7-eja-attempt .se7-eja-subject-row .se7-eja-subject-state{font-size:12px;color:#dcfce7;background:#075d58;padding:5px 10px;border-radius:20px}
#se7-eja-attempt .se7-eja-subject-row .se7-eja-subject-chevron{font-size:20px}
#se7-eja-attempt .se7-eja-question-panel{border:1px solid #1685c4;border-radius:12px;background:#071e35;padding:18px 20px;margin-top:-3px;margin-bottom:10px}
#se7-eja-attempt fieldset{border:1px solid #255473;border-radius:11px;background:#0d2b47;padding:14px;margin-bottom:13px;color:#f8fafc}
#se7-eja-attempt fieldset label{display:flex;align-items:center;gap:11px;margin:7px 0;padding:10px 12px;border:1px solid #245879;border-radius:9px;cursor:pointer;color:#f8fafc}
#se7-eja-attempt fieldset label:has(input:checked){border-color:#1fc3fd;background:#104773}
#se7-eja-attempt input[type=radio]{accent-color:#20c7ff}
#se7-eja-attempt .se7-eja-question-panel>button{margin:8px 8px 0 0}
#se7-eja-attempt #eja-save-status{font-size:12px;color:#a5dff6}
@media(max-width:600px){#se7-eja-attempt{width:97vw;padding:13px;max-height:96dvh}#se7-eja-attempt .se7-eja-question-panel{padding:10px}#se7-eja-attempt .se7-eja-clock{padding:12px}}
`;d.append(style,timer,saveStatus,body);const groups=[...new Set(attempt.questions.map(q=>q.disciplinaId||'legado'))];
function started(id){return attempt.questions.some((q,i)=>(q.disciplinaId||'legado')===id&&Number.isInteger(answers[String(i)])&&answers[String(i)]>=0&&answers[String(i)]<q.opcoes.length);}
function updateProgress(){for(const id of groups){const badge=[...body.querySelectorAll('[data-eja-progress]')].find(n=>n.dataset.ejaProgress===id),idle=[...body.querySelectorAll('[data-eja-idle]')].find(n=>n.dataset.ejaIdle===id);if(!((attempt.enviadas||[]).includes(id))){const hasAnswer=started(id);if(badge)badge.hidden=!hasAnswer;if(idle)idle.hidden=hasAnswer;}}}
function draw(key=null){
 body.replaceChildren();
 const completed=(attempt.enviadas||[]).length,percentage=Math.round(completed/Math.max(1,groups.length)*100);
 const summary=E('section');summary.className='se7-eja-dashboard';
 const top=E('div');top.className='se7-eja-dashboard-top';const intro=E('div');
 const eyebrow=E('small','PORTAL DO ALUNO · SE7');eyebrow.className='se7-eja-dashboard-eyebrow';
 intro.append(eyebrow,E('h3','Minhas Avaliações'),E('p','Acompanhe seu progresso por disciplina'));
 const cap=E('span','🎓');cap.className='se7-eja-dashboard-cap';cap.setAttribute('aria-hidden','true');top.append(intro,cap);summary.append(top);
 const stats=E('div');stats.className='se7-eja-dashboard-stats';
 for(const [value,title] of [[String(groups.length).padStart(2,'0'),'Disciplinas'],[String(completed).padStart(2,'0'),'Concluídas'],[percentage+'%','Progresso']]){
  const tile=E('div');tile.className='se7-eja-dashboard-stat';tile.append(E('strong',value),E('span',title));stats.append(tile);
 }
 summary.append(stats);
 const progressHead=E('div');progressHead.className='se7-eja-dashboard-progress-head';progressHead.append(E('strong','Percentual concluído'),E('span',percentage+'%'));
 const track=E('div');track.className='se7-eja-dashboard-track';track.setAttribute('role','progressbar');track.setAttribute('aria-label','Progresso das disciplinas');track.setAttribute('aria-valuemin','0');track.setAttribute('aria-valuemax','100');track.setAttribute('aria-valuenow',String(percentage));
 const fill=E('span');fill.style.width=percentage+'%';track.append(fill);summary.append(progressHead,track);body.append(summary);
 const heading=E('h3','Disciplinas da avaliação');heading.className='se7-eja-dashboard-section-title';body.append(heading);
 for(const id of groups){
  const q=attempt.questions.find(q=>(q.disciplinaId||'legado')===id),done=(attempt.enviadas||[]).includes(id),active=key===id;
  const name=q.disciplinaNome||'Prova EJA',visual=se7EjaVisual(name),startedHere=started(id);
  const btn=E('button');btn.type='button';btn.className='se7-eja-subject-row se7-eja-dashboard-subject'+(active?' se7-eja-active':'');
  const visualIcon=E('span',visual.icon);visualIcon.className='se7-eja-dashboard-subject-icon';visualIcon.style.borderColor=visual.color;visualIcon.style.background=visual.background;visualIcon.setAttribute('aria-hidden','true');btn.append(visualIcon);
  const content=E('span');content.className='se7-eja-dashboard-subject-info';
  const label=E('span',name);label.className='se7-eja-subject-label';content.append(label);
  if(done){
   const state=E('span');state.className='se7-eja-dashboard-subject-status se7-eja-dashboard-complete';
   const mark=E('span','✓');mark.setAttribute('aria-hidden','true');state.append(mark,E('span','Concluída'));content.append(state);
  }else{
   const progress=E('span');progress.className='se7-eja-progress se7-eja-dashboard-subject-status';progress.dataset.ejaProgress=id;progress.hidden=!startedHere;
   const hourglass=E('span','⌛');hourglass.className='se7-eja-hourglass';hourglass.setAttribute('aria-hidden','true');progress.append(hourglass,E('span','Já iniciada'));content.append(progress);
   const idle=E('span');idle.className='se7-eja-not-started se7-eja-dashboard-subject-status';idle.dataset.ejaIdle=id;idle.hidden=startedHere;
   const dot=E('span');dot.className='se7-eja-not-started-dot';dot.setAttribute('aria-hidden','true');idle.append(dot,E('span','Não iniciada'));content.append(idle);
  }
  btn.append(content);const chevron=E('span',done?'✓':active?'⌃':'⌄');chevron.className='se7-eja-subject-chevron';chevron.setAttribute('aria-hidden','true');btn.append(chevron);
  btn.disabled=done;btn.setAttribute('aria-expanded',String(active&&!done));btn.onclick=()=>draw(active?null:id);body.append(btn);
  if(active&&!done){const panel=E('div');panel.className='se7-eja-question-panel';body.append(panel);drawQuestions(id,panel);}
 }
 const hint=E('p','Novas disciplinas liberadas pela instituição são incluídas automaticamente na sua avaliação.');hint.className='se7-eja-dashboard-hint';body.append(hint);
}
function drawQuestions(key,panel){const body=panel;
const indices=attempt.questions.flatMap((q,i)=>(q.disciplinaId||'legado')===key?[i]:[]);body.append(E('h3',attempt.questions[indices[0]].disciplinaNome||'Prova EJA'));for(const i of indices){const q=attempt.questions[i],card=E('fieldset');const header=E('div');header.className='se7-eja-question-header';header.style.cssText='display:flex;align-items:flex-start;gap:12px;flex-wrap:wrap';const sentence=E('div',(indices.indexOf(i)+1)+'. '+q.enunciado);sentence.style.cssText='flex:1 1 180px;min-width:0;font-weight:600;white-space:pre-wrap;overflow-wrap:anywhere;text-align:justify;text-justify:inter-word;line-height:1.6';header.append(sentence);if(q.imagem&&/^data:image\/jpeg;base64,/.test(q.imagem)){const picture=E('img');picture.src=q.imagem;picture.alt='Imagem ilustrativa da questão';picture.style.cssText='width:36%;max-width:200px;max-height:160px;object-fit:contain;border-radius:8px';picture.onclick=()=>{const pop=modal('Imagem ilustrativa');const big=E('img');big.src=q.imagem;big.alt=picture.alt;big.style.cssText='width:100%;height:auto;max-height:70vh;object-fit:contain';pop.append(big);};header.append(picture);}card.append(header);q.opcoes.forEach((o,j)=>{const label=E('label'),radio=E('input');radio.type='radio';radio.name='eja-question-'+i;radio.value=j;radio.checked=answers[String(i)]===j;radio.onchange=()=>{answers[String(i)]=j;dirty=true;remember();updateProgress();saveStatus.textContent='Salvando respostas…';clearTimeout(saveTimer);saveTimer=setTimeout(()=>flush().catch(()=>{}),350);};label.className='se7-eja-payment-option';label.append(radio,E('span',String.fromCharCode(65+j)+') '+o));card.append(label);});body.append(card);}
body.append(buttons('Enviar disciplina',async()=>{if(indices.some(i=>!Number.isInteger(answers[String(i)])))throw Error('Responda todas as questões desta disciplina.');await flush();const patch=Object.fromEntries(indices.map(i=>[String(i),answers[String(i)]]));if(!window.confirm('Enviar esta disciplina? Depois de enviar, as respostas não poderão ser alteradas.'))return;const result=await api('eja-exam-submit-subject',{disciplinaId:key,answers:patch});if(result.complete){clearInterval(clock);document.getElementById('se7-eja-attempt')?.close();attempt=result.attempt;await load();const out=modal('Resultado da avaliação EJA');out.append(E('h3',attempt.approved?'✓ Parabéns! Você foi aprovado!':'✕ Infelizmente você foi reprovado.'),E('p','Nota final: '+attempt.grade.toFixed(1)),E('p',attempt.approved?'Em breve, seu diploma será emitido.':'Motivo: '+(attempt.grade<5?'Abaixo de 50% dos acertos. ':'')+(attempt.zeradas?.length?'Zerou: '+attempt.zeradas.join(', '):'')+'. Em breve você poderá remarcar uma recuperação.'));return;}attempt.enviadas=result.enviadas;sequence++;remember();draw();}),buttons('Voltar',async()=>{await flush();draw();}));}draw();clearInterval(clock);const updateClock=()=>{const now=Date.now()+offset,remaining=Math.max(0,Date.parse(attempt.deadlineAt)-now),grace=now>=Date.parse(attempt.cutoffAt);const duration=grace?remaining:Math.max(0,Date.parse(attempt.cutoffAt)-now);const hh=String(Math.floor(duration/3600000)).padStart(2,'0'),mm=String(Math.floor(duration/60000)%60).padStart(2,'0'),ss=String(Math.floor(duration/1000)%60).padStart(2,'0');timer.replaceChildren(E('span',grace?'⌛':'◷'));timer.firstChild.className='se7-eja-clock-icon';const caption=E('strong',grace?'Tempo de tolerância:':'Tempo restante:');timer.append(caption);const digits=E('span',hh+':'+mm+':'+ss);digits.className='se7-eja-digits';timer.append(digits);const tip=E('span',grace?'Encerramento às 20h20':'Tolerância após 20h • até 20h20');tip.className='se7-eja-grace-label';timer.append(tip);timer.classList.toggle('se7-eja-warning',grace);if(!remaining)void finishExam(true);};updateClock();clock=setInterval(updateClock,1000);}
async function closeAttempt(d){if(d.dataset.closing==='1')return;d.dataset.closing='1';const closeButton=d.querySelector('header button');if(closeButton)closeButton.disabled=true;clearTimeout(saveTimer);const label=document.getElementById('eja-save-status');if(label)label.textContent='Salvando respostas antes de sair…';try{await flush();clearInterval(clock);d.close();await load();}catch(e){if(label)label.textContent='Não foi possível confirmar o salvamento: '+(e?.message||'verifique sua conexão');d.dataset.closing='';if(closeButton)closeButton.disabled=false;}}
async function finishExam(expired){if(finishing)return;finishing=true;try{clearTimeout(saveTimer);if(!expired)await flush();const r=await api('eja-exam-finish',{answers:expired?{}:answers});clearInterval(clock);document.getElementById('se7-eja-attempt')?.close();try{sessionStorage.removeItem(journalKey());}catch{}attempt=r.attempt;await load();if(current.contract?.secondCents)void billing(2).then(load).catch(()=>{});const d=modal('Resultado da prova');d.append(E('p','Nota: '+attempt.grade.toFixed(1)),E('p',attempt.approved?'APROVADO(A)':'REPROVADO(A)'),E('p','Respostas corretas: '+attempt.correct+' de '+attempt.total+'.'));}catch(e){const label=document.getElementById('eja-save-status');if(label)label.textContent=e.message;}finally{finishing=false;}}
window.SE7EjaRefresh=load;window.SE7EjaStartWithRules=iniciarEjaComOrientacoes;window.baixarMaterialEstudoEJA=openMaterial;window.abrirTelaProvaOnlineEJA=iniciarEjaComOrientacoes;window.enviarProvaEJAAluno=()=>finishExam(false);
let queued=false;new MutationObserver(()=>{if(queued)return;queued=true;queueMicrotask(()=>{queued=false;const box=document.getElementById('bloco-acoes-eja');if(box&&!box.dataset.se7Managed){box.dataset.se7Managed='loading';box.replaceChildren(E('p','Consultando sua situação EJA…'));void load();}});}).observe(document.body,{childList:true,subtree:true});document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='hidden'&&dirty)void flush().catch(()=>{});});queueMicrotask(()=>{const box=document.getElementById('bloco-acoes-eja');if(box&&!box.dataset.se7Managed){box.dataset.se7Managed='loading';void load();}});window.addEventListener('beforeunload',e=>{if(dirty||flight){e.preventDefault();e.returnValue='';}});
})();
