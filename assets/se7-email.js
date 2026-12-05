(()=>{
 const labels={duplicado:'Reenvio bloqueado — evento já registrado',duplicado_em_conferencia:'Reenvio bloqueado — envio anterior sem confirmação',pendente:'Aguardando envio',enviando:'Envio em andamento',enviado:'Aceito pelo serviço de e-mail',falha:'Falha — pode tentar novamente',conferir:'Sem confirmação — confira no EmailJS',sem_email:'E-mail ausente, inválido ou alterado',aguardando_disciplina:'Confira a disciplina no calendário',cancelado:'Aviso cancelado',desativado:'Envio desativado',limite_tentativas:'Limite de tentativas atingido'};
 let chain=Promise.resolve();const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function notice(message){if(!document.getElementById('tab-frequencia')&&!document.getElementById('email-config-status')){console.warn(message);return;}let el=document.getElementById('se7-email-notice');if(!el){el=document.createElement('div');el.id='se7-email-notice';el.setAttribute('role','status');el.style.cssText='position:fixed;bottom:18px;left:18px;right:18px;z-index:10000;padding:12px;border-radius:12px;background:#1e3a8a;color:white;font-size:12px;max-width:500px;';document.body.append(el);}el.textContent=message;clearTimeout(el.timer);el.timer=setTimeout(()=>el.remove(),30000);}
 async function send(id){for(let tries=0;tries<15;tries++){const r=await SE7.api('email-send',{id});if(r.status!=='aguarde')return r;await wait(Math.min(3000,Math.max(200,r.retryAfterMs||1200)));}throw Error('O aviso permanece na fila de envio.');}
 function consume(ids=[]){const work=async()=>{let problems=0;for(const id of [...new Set(ids)]){try{const r=await send(id);if(!['enviado','enviando','cancelado','duplicado'].includes(r.status))problems++;}catch{problems++;}}if(problems)notice('Registro salvo. '+problems+' aviso(s) precisam de atenção. Consulte Sistemas → E-mails acadêmicos.');};chain=chain.then(work,work);return chain;}
 async function notify(action,values){try{const r=await SE7.api(action,values);return consume(r.jobs||[]);}catch(e){const label=({'email-grade':'Notas','email-attendance':'Presença','email-documents':'Documentos'}[action]||'E-mail');const detail=e.httpStatus?' (HTTP '+e.httpStatus+')':'';console.warn('SE7 E-mail: preparação não concluída',action,e.httpStatus||'',e.message);notice('Registro salvo. '+label+': '+(e.message||'Não foi possível conectar ao serviço.')+detail+' Consulte Sistemas → E-mails acadêmicos.');}}
 const types={presenca:'Presença',nota:'Notas',documentos:'Documentos',nota_editada:'Nota alterada',frequencia_editada:'Frequência corrigida',matricula:'Matrícula efetivada'};
 let jobs=[],historyBusy=false,pendingBusy=false;
 const byId=id=>document.getElementById(id);
 function node(tag,text,className){
  const el=document.createElement(tag);el.textContent=text;
  if(className)el.className=className;
  return el;
 }
 const searchKey=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 function renderHistory(){
  const list=byId('email-history'),term=searchKey(byId('email-history-search').value).trim();
  const filtered=jobs.filter(j=>searchKey([j.studentName,j.email,types[j.type]||j.type,labels[j.status]||j.status].join(' ')).includes(term));
  list.replaceChildren();
  if(!filtered.length){list.append(node('p',term?'Nenhum aviso corresponde à busca.':'Ainda não há avisos registrados.'));return;}
  for(const j of filtered){
   const row=emailRow(j);
   if(['pendente','falha'].includes(j.status)&&j.attempts<5){
    const button=node('button',j.status==='falha'?'Tentar novamente':'Enviar aviso','se7-polo-button');
    button.type='button';
    button.onclick=async()=>{button.disabled=true;try{await consume([j.id]);await history();}finally{button.disabled=false;}};
    row.append(button);
   }
   list.append(row);
  }
 }
 function emailRow(j){
 const row=node('article','');
 row.append(node('strong',j.studentName||'Aluno'),node('p',(types[j.type]||j.type)+' · '+new Date(j.createdAt).toLocaleString('pt-BR')));
 if(j.email)row.append(node('p',j.email));
 row.append(node('span',labels[j.status]||j.status,'se7-email-result'));
 if(j.error)row.append(node('p',j.error));
  return row;
 }
 async function history(){
  const status=byId('email-config-status'),list=byId('email-history'),search=byId('email-history-search');
  if(!status||!list||!search||historyBusy)return;
  historyBusy=true;status.textContent='Consultando…';
  try{
   const response=await SE7.api('email-list');
   jobs=response.jobs;
   status.textContent=!response.config.enabled?'Envio desativado.':!response.config.ready?'Configuração incompleta: '+response.config.missing.join(', '):
    'Últimos '+jobs.length+' avisos. O aceite pelo serviço deixa a entrega e a leitura sem confirmação.';
   search.oninput=renderHistory;
   renderHistory();
  }catch(e){status.textContent=e.message+(e.httpStatus?' (HTTP '+e.httpStatus+')':'');}
  finally{historyBusy=false;}
 }
 async function loadPending(){
  const button=byId('email-process-pending'),status=byId('email-pending-status'),list=byId('email-pending-list');
  button.disabled=true;
  const response=await SE7.api('email-pending',{preview:true});
  list.replaceChildren(...response.jobs.map(emailRow));
  button.disabled=!response.jobs.length;
  status.textContent=response.jobs.length?response.jobs.length+' aviso(s) na fila.':'Nenhum e-mail pendente de envio.';
 }
 async function pending(){
  const button=byId('email-process-pending'),status=byId('email-pending-status');
  if(!button||!status||button.disabled||pendingBusy)return;
  pendingBusy=button.disabled=true;status.textContent='Processando fila…';
  try{
   const r=await SE7.api('email-pending');await consume(r.jobs);
   if(byId('email-history-dialog')?.open)await history();
   await loadPending();
  }catch(e){status.textContent=e.message;button.disabled=false;}
  finally{pendingBusy=false;}
 }
 function open(section){
  const dialog=byId('email-'+section+'-dialog');
  if(!dialog||dialog.open)return;
  dialog.showModal();
  if(section==='history')void history();
  if(section==='pending'&&!pendingBusy){
   pendingBusy=true;
   byId('email-pending-status').textContent='Consultando fila…';
   byId('email-pending-list').replaceChildren();
   void loadPending().catch(e=>{byId('email-pending-status').textContent=e.message;}).finally(()=>{pendingBusy=false;});
  }
 }
 window.SE7Email={consume,notify,history,pending,open,warning:notice};
})();
