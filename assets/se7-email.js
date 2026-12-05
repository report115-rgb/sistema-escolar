(()=>{
 const labels={duplicado:'Reenvio bloqueado — evento já registrado',duplicado_em_conferencia:'Reenvio bloqueado — envio anterior sem confirmação',pendente:'Aguardando envio',enviando:'Envio em andamento',enviado:'Aceito pelo serviço de e-mail',falha:'Falha — pode tentar novamente',conferir:'Sem confirmação — confira no EmailJS',sem_email:'E-mail ausente, inválido ou alterado',aguardando_disciplina:'Confira a disciplina no calendário',cancelado:'Aviso cancelado',desativado:'Envio desativado',limite_tentativas:'Limite de tentativas atingido'};
 let chain=Promise.resolve();const wait=ms=>new Promise(resolve=>setTimeout(resolve,ms));
 function notice(message){if(!document.getElementById('tab-frequencia')&&!document.getElementById('email-config-status')){console.warn(message);return;}let el=document.getElementById('se7-email-notice');if(!el){el=document.createElement('div');el.id='se7-email-notice';el.setAttribute('role','status');el.style.cssText='position:fixed;bottom:18px;left:18px;right:18px;z-index:10000;padding:12px;border-radius:12px;background:#1e3a8a;color:white;font-size:12px;max-width:500px;';document.body.append(el);}el.textContent=message;clearTimeout(el.timer);el.timer=setTimeout(()=>el.remove(),30000);}
 async function send(id){for(let tries=0;tries<15;tries++){const r=await SE7.api('email-send',{id});if(r.status!=='aguarde')return r;await wait(Math.min(3000,Math.max(200,r.retryAfterMs||1200)));}throw Error('O aviso permanece na fila de envio.');}
 function consume(ids=[]){const work=async()=>{let problems=0;for(const id of [...new Set(ids)]){try{const r=await send(id);if(!['enviado','enviando','cancelado','duplicado'].includes(r.status))problems++;}catch{problems++;}}if(problems)notice('Registro salvo. '+problems+' aviso(s) precisam de atenção. Consulte Sistemas → E-mails acadêmicos.');};chain=chain.then(work,work);return chain;}
 async function notify(action,values){try{const r=await SE7.api(action,values);return consume(r.jobs||[]);}catch(e){const label=({'email-grade':'Notas','email-attendance':'Presença','email-documents':'Documentos'}[action]||'E-mail');const detail=e.httpStatus?' (HTTP '+e.httpStatus+')':'';console.warn('SE7 E-mail: preparação não concluída',action,e.httpStatus||'',e.message);notice('Registro salvo. '+label+': '+(e.message||'Não foi possível conectar ao serviço.')+detail+' Consulte Sistemas → E-mails acadêmicos.');}}
 const types={presenca:'Presença',nota:'Notas',documentos:'Documentos',nota_editada:'Nota alterada',frequencia_editada:'Frequência corrigida',matricula:'Matrícula efetivada'};
 let jobs=[],visibleJobs=10,historyBusy=false;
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
  for(const j of filtered.slice(0,visibleJobs)){
   const row=node('article','');
   row.append(node('strong',j.studentName||'Aluno'),node('p',(types[j.type]||j.type)+' · '+new Date(j.createdAt).toLocaleString('pt-BR')));
   if(j.email)row.append(node('p',j.email));
   row.append(node('span',labels[j.status]||j.status,'se7-email-result'));
   if(j.error)row.append(node('p',j.error));
   if(['pendente','falha'].includes(j.status)&&j.attempts<5){
    const button=node('button',j.status==='falha'?'Tentar novamente':'Enviar aviso','se7-polo-button');
    button.type='button';
    button.onclick=async()=>{button.disabled=true;try{await consume([j.id]);await history();}finally{button.disabled=false;}};
    row.append(button);
   }
   list.append(row);
  }
  if(filtered.length>visibleJobs){
   const more=node('button','Mostrar mais ('+(filtered.length-visibleJobs)+')','se7-polo-button');more.type='button';
   more.onclick=()=>{visibleJobs+=10;renderHistory();};
   list.append(more);
  }
 }
 async function history(){
  const status=byId('email-config-status'),list=byId('email-history'),search=byId('email-history-search');
  if(!status||!list||!search||historyBusy)return;
  historyBusy=true;status.textContent='Consultando…';
  try{
   const response=await SE7.api('email-list');
   jobs=response.jobs;visibleJobs=10;
   status.textContent=!response.config.enabled?'Envio desativado.':!response.config.ready?'Configuração incompleta: '+response.config.missing.join(', '):
    'Últimos '+jobs.length+' avisos. O aceite pelo serviço deixa a entrega e a leitura sem confirmação.';
   search.oninput=()=>{visibleJobs=10;renderHistory();};
   renderHistory();
  }catch(e){status.textContent=e.message+(e.httpStatus?' (HTTP '+e.httpStatus+')':'');}
  finally{historyBusy=false;}
 }
 async function pending(){
  const button=byId('email-process-pending'),status=byId('email-pending-status');
  if(!button||!status||button.disabled)return;
  button.disabled=true;status.textContent='Processando fila…';
  try{
   const r=await SE7.api('email-pending');await consume(r.jobs);
   if(byId('email-history-dialog')?.open)await history();
   status.textContent=(r.jobs.length?'Fila processada. Consulte o histórico para conferir o resultado.':'Não há avisos pendentes para envio.')+
    (r.blocked?' '+r.blocked+' aviso(s) repetidos ou antigos foram bloqueados.':'');
  }catch(e){status.textContent=e.message;}
  finally{button.disabled=false;}
 }
 function open(section){
  const dialog=byId('email-'+section+'-dialog');
  if(!dialog||dialog.open)return;
  if(section==='enrollment')enrollmentCheckUI();
  dialog.showModal();
  if(section==='history')void history();
 }
 function enrollmentCheckUI(){const host=document.getElementById('email-enrollment-host');if(!host)return;const existing=document.getElementById('email-enrollment-check');if(existing){const select=existing.querySelector('select'),selected=select.value;select.replaceChildren(new Option('Selecione o aluno',''));for(const s of (typeof students!=='undefined'?students:[]))select.add(new Option((s.fullname||'Aluno')+' — '+(s.code||''),s.id));select.value=selected;return;}const box=document.createElement('section');box.id='email-enrollment-check';const select=document.createElement('select');select.setAttribute('aria-label','Selecionar aluno para conferir o e-mail de matrícula');select.className='w-full p-2 border rounded bg-transparent';select.add(new Option('Selecione o aluno',''));for(const s of (typeof students!=='undefined'?students:[]))select.add(new Option((s.fullname||'Aluno')+' — '+(s.code||''),s.id));const result=document.createElement('p');result.className='text-sm';result.setAttribute('role','status');const check=document.createElement('button'),send=document.createElement('button');check.type=send.type='button';check.textContent='Consultar envio';send.textContent='Enviar aviso de matrícula';check.className='se7-polo-button';send.className='se7-primary-button';let busy=false,eligible=false;send.disabled=true;select.onchange=()=>{eligible=false;send.disabled=true;result.textContent='Clique em Consultar envio para conferir este aluno.';};async function run(prepare){if(busy||!select.value||prepare&&!eligible)return;busy=true;select.disabled=check.disabled=send.disabled=true;result.textContent='Aguarde…';try{if(prepare)await notify('email-enrollment',{studentId:select.value});const r=await SE7.api('email-enrollment-status',{studentId:select.value});eligible=r.eligible===true&&!r.jobs.some(j=>['enviado','enviando','conferir','duplicado_em_conferencia'].includes(j.status));result.textContent=r.studentName+' — '+r.email+' · '+(r.eligibilityReason?r.eligibilityReason+' ':'')+(!r.config.enabled?'Envio desativado nas configurações. ':!r.config.ready?'Configuração incompleta. ':'')+(r.jobs.length?r.jobs.map(j=>(labels[j.status]||j.status)+(j.acceptedAt?' em '+new Date(j.acceptedAt).toLocaleString('pt-BR'):'')+(j.error?' — '+j.error:'')).join(' | '):'Nenhum aviso de matrícula registrado.');}catch(e){result.textContent=e.message;}finally{busy=false;select.disabled=check.disabled=false;send.disabled=!eligible;}}check.onclick=()=>run(false);send.onclick=()=>run(true);const actions=node('div','','se7-email-enrollment-actions');actions.append(check,send);box.append(select,actions,result);host.append(box);}
 window.SE7Email={consume,notify,history,pending,open,warning:notice};
})();
