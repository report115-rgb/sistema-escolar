(()=>{'use strict';const E=(t,text)=>{const e=document.createElement(t);if(text!==undefined)e.textContent=text;return e;},money=v=>(v/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});let notices=[],lastCheck=0,noticesBusy=false;
function profile(){for(const key of ['usuario_logado','app_financeiro_user'])try{const v=JSON.parse(sessionStorage.getItem(key)||'null');if(v?.perfil)return v;}catch{}return null;}
function button(label,fn){const b=E('button',label);b.type='button';b.className='se7-eja-button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;const text=b.textContent;b.textContent='Aguarde…';try{await fn();}catch(e){const p=E('p',e.message);p.setAttribute('role','status');b.parentElement?.append(p);}finally{b.disabled=false;b.textContent=text;}};return b;}
function modal(title){const d=E('dialog');d.className='se7-eja-dialog';const h=E('header');h.append(E('h2',title),button('Fechar',async()=>d.close()));d.append(h);d.onclose=()=>d.remove();document.body.append(d);d.showModal();return d;}
async function process(studentId,term){for(let n=0;n<3;n++){const r=await SE7.api('eja-billing-process',{studentId,term});if(r.state==='review')throw Error(r.message);if(r.state!=='pending')return;}return;}
async function openStudent(studentId){const d=modal('Situação EJA'),body=E('div');d.append(body);async function draw(){body.replaceChildren(E('p','Consultando…'));const r=await SE7.api('eja-status',{studentId});body.replaceChildren();if(!r.isEja){body.append(E('p','Este curso não utiliza o ambiente da prova única.'));return;}if(r.legacy)body.append(E('p','Matrícula anterior: condições financeiras preservadas.'));else{const c=r.contract;body.append(E('p','Forma de pagamento: '+c.paymentMode+' • total '+money(c.totalCents)),E('p','Primeiro pagamento: '+(c.paymentState==='confirmed'?'confirmado':'aguardando confirmação')),button('Conferir primeiro pagamento',async()=>{await SE7.api('eja-payment-sync',{studentId});await draw();}));for(const [term,key]of [[1,'first'],[2,'second']])if(r.jobs?.[key]&&r.jobs[key].state!=='done')body.append(button('Consultar / retomar cobrança '+term,async()=>{await process(studentId,term);await draw();}));}
if(r.attempt?.state==='finished')body.append(E('p','Resultado: '+r.attempt.grade+' • '+(r.attempt.approved?'aprovado':'reprovado')));const exam=r.scheduling?.exam||r.exam;body.append(E('p',exam?.date?'Prova agendada com sucesso: '+exam.date.split('-').reverse().join('/')+' • 08h às 20h.':'Aguardando o primeiro agendamento pelo aluno no aplicativo.'));if(r.scheduling?.missed)body.append(E('p','Data não utilizada. Reagendamento exige taxa de R$ 30,00, confirmada pelo aluno.'));if(r.scheduling?.proposal)body.append(E('p','Alteração sugerida: '+r.scheduling.proposal.date.split('-').reverse().join('/')+' — aguardando confirmação do aluno.'));
if(profile()?.perfil==='master'){
 const waiver=E('section');waiver.className='se7-eja-panel';waiver.style.cssText='margin-top:14px;padding:16px;background:#102a3a;border:1px solid #26746e;border-radius:12px;color:#e2e8f0';
 const caption=E('h3','Liberação administrativa da prova EJA');caption.style.cssText='font-weight:700;margin-bottom:8px;color:#a7f3d0';
 const desc=E('p','Exclusivo Master: agendar, reagendar ou ativar uma prova ainda não iniciada, sem taxa. Tentativas concluídas são arquivadas para preservar respostas, notas e datas. Provas em andamento e cobranças existentes permanecem protegidas.');
 const label=E('label','Nova data para realizar a prova');label.style.cssText='display:block;margin:12px 0 6px;font-weight:600';
 const input=E('input');input.type='date';input.required=true;const today=new Date();const yyyy=today.getFullYear(),mm=String(today.getMonth()+1).padStart(2,'0'),dd=String(today.getDate()).padStart(2,'0');input.min=yyyy+'-'+mm+'-'+dd;input.value=exam?.date&&exam.date>=input.min?exam.date:input.min;input.style.cssText='display:block;width:100%;padding:10px;background:#0f172a;color:#fff;border:1px solid #64748b;border-radius:8px';
 const showMessage=(title,message)=>{const notice=modal(title);notice.style.cssText='background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:14px;padding:18px;max-width:min(92vw,480px)';const p=E('p',message);p.style.cssText='line-height:1.6;white-space:pre-wrap;margin:14px 0';const ok=E('button','Entendi');ok.type='button';ok.className='se7-eja-button';ok.onclick=()=>notice.close();notice.append(p,ok);};
 const confirmBtn=button('Agendar / Reagendar / Ativar prova · Sem taxa',async()=>{
  if(!input.value){showMessage('Data obrigatória','Selecione uma nova data antes de habilitar a prova.');return;}
  if(r.attempt&&r.attempt.state!=='finished'){showMessage('Prova em andamento','Uma tentativa em andamento não pode ser reiniciada.');return;}
  if(r.scheduling?.fee||r.scheduling?.hasRescheduleBilling){showMessage('Agendamento não autorizado','Não é possível habilitar o agendamento: já foi gerado um boleto de reagendamento para este aluno. Consulte o Financeiro.');return;}
  const confirmation=modal('Confirmar liberação administrativa');
  confirmation.style.cssText='background:#0f172a;color:#f8fafc;border:1px solid #334155;border-radius:14px;padding:18px;max-width:min(92vw,480px)';
  confirmation.append(E('p','Liberar a avaliação em '+input.value.split('-').reverse().join('/')+' sem taxa? '+(r.attempt?.state==='finished'?'A tentativa concluída será preservada no histórico, e uma nova tentativa ficará disponível.':'A liberação será registrada no histórico administrativo.')));
  const reason=E('select');for(const v of ['Teste administrativo','Recuperação','Nova oportunidade','Correção de ocorrência']){const o=E('option',v);o.value=v;reason.append(o);}reason.style.cssText='width:100%;padding:10px;margin-top:10px;background:#0f172a;color:white';confirmation.append(E('label','Motivo da autorização'),reason);
  const actions=E('div');actions.style.cssText='display:flex;gap:10px;justify-content:flex-end;margin-top:16px';
  const cancel=E('button','Cancelar');cancel.className='se7-eja-button';cancel.onclick=()=>confirmation.close();
  const approve=E('button','Confirmar liberação');approve.className='se7-eja-button';approve.onclick=async()=>{
   approve.disabled=true;approve.textContent='Verificando cobranças…';
   try{await SE7.api('eja-admin-rebook',{studentId,date:input.value,reason:reason.value});confirmation.close();showMessage('Agendamento habilitado','A nova data foi autorizada e a taxa de R$ 30,00 foi isenta. Nenhum boleto foi gerado.');await draw();}
   catch(e){confirmation.close();showMessage('Não foi possível habilitar',e.message||'Consulte a situação financeira do aluno.');}
   finally{approve.disabled=false;approve.textContent='Confirmar liberação';}
  };
  actions.append(cancel,approve);confirmation.append(actions);
 });
 confirmBtn.style.cssText='display:block;width:100%;margin-top:12px;background:#047857;color:#fff;min-height:42px;border-radius:9px;font-weight:700';
 waiver.append(caption,desc,label,input,confirmBtn);body.append(waiver);
}
if(['master','secretaria'].includes(profile()?.perfil)&&exam?.date&&!r.attempt&&!r.scheduling?.missed){body.append(button('Editar — sugerir nova data',async()=>{const f=E('form'),date=E('input');date.type='date';date.required=true;date.min=r.scheduling?.minDate||'';date.value=r.scheduling?.proposal?.date||'';const message=E('p'),save=E('button','Enviar proposta ao aluno');save.type='submit';save.className='se7-eja-button';f.append(E('p','A data só será confirmada quando o próprio aluno salvar no aplicativo.'),date,message,save);f.onsubmit=async e=>{e.preventDefault();save.disabled=true;save.textContent='Aguarde…';try{await SE7.api('eja-schedule-propose',{studentId,date:date.value});await draw();}catch(err){message.textContent=err.message;save.disabled=false;save.textContent='Enviar proposta ao aluno';}};body.append(f);}));}}
try{await draw();}catch(e){body.replaceChildren(E('p',e.message));}}

function choiceForm(cfg,done){const f=E('form');f.className='se7-eja-panel';f.append(E('h3','Condição de pagamento — nova matrícula EJA'));const select=E('select');select.add(new Option('Selecione a condição',''));select.add(new Option('Pix à vista — '+money(cfg.cashCents),'pix'));select.add(new Option('Boleto à vista — '+money(cfg.cashCents),'cash'));select.add(new Option('Boleto — 2 parcelas de '+money((cfg.boletoCents??cfg.installmentCents)/2),'boleto'));select.add(new Option('Cartão — '+money(cfg.installmentCents)+' em até duas vezes','card'));select.required=true;const parts=E('select');parts.hidden=true;select.onchange=()=>{parts.hidden=select.value!=='card';};parts.add(new Option('Cartão em 2 vezes',2));parts.add(new Option('Cartão em 1 vez',1));const save=E('button','Confirmar condição');save.type='submit';save.className='se7-eja-button';f.append(select,parts,E('p','Primeiro boleto: dois dias após a matrícula. Segunda parcela do boleto: dois dias após a conclusão da primeira tentativa, independentemente do resultado.'),save);f.onsubmit=e=>{e.preventDefault();done({paymentMode:select.value==='pix'?'cash':select.value,...(select.value==='pix'?{cashPaymentType:'PIX'}:{}),cardInstallments:Number(parts.value),pricingRevision:cfg.revision});};return f;}
async function newEnrollmentChoice(course){if(course?.ejaMode==='modular')return null;if(!/eja|supletivo/i.test((course?.name||'')+' '+(course?.nivel||'')+' '+(course?.sigla||'')))return null;const {settings,offer}=await SE7.api('eja-settings-get');const cfg=offer||settings;if(!cfg.active)return null;return new Promise((resolve,reject)=>{const d=modal('Pagamento da nova matrícula EJA');let selected=false;d.append(choiceForm(cfg,data=>{selected=true;d.close();resolve(data);}));d.addEventListener('close',()=>{if(!selected)reject(Error('Matrícula cancelada antes da gravação. Selecione uma condição de pagamento para continuar.'));});});}
function cashPromotionFields(cfg,today){
 const box=E('fieldset');
 box.className='se7-eja-panel';
 box.append(E('legend','Promoção EJA Prova Única'));
 const enabled=E('input');
 enabled.type='checkbox';
 enabled.checked=Boolean(cfg.cashPromotion);
 const toggle=E('label');
 toggle.className='se7-eja-payment-option';
 toggle.append(enabled,E('span','Ativar valor promocional'));
 const fields=E('div');
 fields.className='se7-eja-staff-grid';
 const amount=E('input');
 amount.type='number';
 amount.min='1';
 amount.step='.01';
 if(cfg.cashPromotion)amount.value=(cfg.cashPromotion.cashCents/100).toFixed(2);
 const boleto=E('input');boleto.type='number';boleto.min='1';boleto.step='.02';if(cfg.cashPromotion?.boletoCents!=null)boleto.value=(cfg.cashPromotion.boletoCents/100).toFixed(2);
 const boletoLabel=E('label','Valor promocional total no boleto (opcional)');boletoLabel.append(boleto);
 const duration=E('select');
 duration.add(new Option('Prazo indeterminado','open'));
 duration.add(new Option('Com data de término','date'));
 duration.value=cfg.cashPromotion?.endsOn?'date':'open';
 const end=E('input');
 end.type='date';
 end.value=cfg.cashPromotion?.endsOn||'';
 const endLabel=E('label','Data de término');
 endLabel.append(end);
 const amountLabel=E('label','Valor promocional à vista');
 amountLabel.append(amount);
 const durationLabel=E('label','Prazo da promoção');
 durationLabel.append(duration);
 fields.append(amountLabel,boletoLabel,durationLabel,endLabel);
 const update=()=>{
  fields.hidden=!enabled.checked;
  fields.style.display=fields.hidden?'none':'';
  amount.disabled=!enabled.checked;
  amount.required=enabled.checked;boleto.disabled=!enabled.checked;
  endLabel.hidden=duration.value!=='date';
  endLabel.style.display=endLabel.hidden?'none':'';
  end.disabled=!enabled.checked||endLabel.hidden;
  end.required=!end.disabled;
 };
 enabled.onchange=duration.onchange=update;
 update();
 box.append(toggle,fields,E('p','Válida até o fim da data escolhida, no horário de Brasília. Depois, novas matrículas voltam aos valores normais.'));
 if(cfg.cashPromotion?.endsOn&&cfg.cashPromotion.endsOn<today)box.append(E('p','Promoção encerrada. Os valores normais estão em vigor.'));
 return {box,value:()=>enabled.checked?{cashCents:Math.round(Number(amount.value)*100),boletoCents:boleto.value.trim()?Math.round(Number(boleto.value)*100):null,endsOn:duration.value==='date'?end.value:null}:null};
}
async function drawSettings(target){target.replaceChildren(E('p','Carregando condições…'));try{const r=await SE7.api('eja-settings-get'),cfg=r.settings,f=E('form');f.className='se7-eja-panel se7-eja-settings-form';const grid=E('div');grid.className='se7-eja-staff-grid';const fields={};for(const [key,label]of [['cashCents','Valor à vista normal'],['installmentCents','Valor total parcelado']]){const l=E('label',label),i=E('input');i.type='number';i.min='1';i.step='.01';i.required=true;i.value=(cfg[key]/100).toFixed(2);i.className='w-full px-3 py-2 rounded text-slate-900';fields[key]=i;l.append(i);grid.append(l);}const active=E('input');active.type='checkbox';active.checked=cfg.active;const l=E('label');l.className='se7-eja-payment-option';l.append(active,E('span','Ativar estas condições para novas matrículas EJA'));const save=E('button','Salvar condições da EJA');save.type='submit';save.className='se7-eja-button';save.disabled=profile()?.perfil!=='master';const message=E('p');message.setAttribute('role','status');const rules=E('details');
rules.className='se7-eja-settings-rules';
rules.append(E('summary','Regras de pagamento e agendamento'));
const ruleList=E('ul');
for(const text of [
 'Boleto em duas parcelas iguais. A primeira vence em dois dias e a segunda após a conclusão da primeira tentativa.',
 'Prova a partir de 30 dias da matrícula, das 8h às 20h, com 20 minutos de tolerância para quem já iniciou.',
 'Confira a integração Asaas antes de ativar. Matrículas e faturas anteriores não são recalculadas.'
])ruleList.append(E('li',text));
rules.append(ruleList);
const promotion=cashPromotionFields(cfg,r.today);f.append(grid,promotion.box,l,rules,message,save);f.onsubmit=async e=>{e.preventDefault();if(save.disabled)return;save.disabled=true;save.textContent='Salvando…';try{await SE7.api('eja-settings-save',{settings:{active:active.checked,cashCents:Math.round(Number(fields.cashCents.value)*100),installmentCents:Math.round(Number(fields.installmentCents.value)*100),revision:cfg.revision,cashPromotion:promotion.value()}});await drawSettings(target);const p=E('p','Condições salvas com sucesso.');p.setAttribute('role','status');target.append(p);}catch(err){message.textContent=err.message;save.disabled=false;save.textContent='Salvar condições da EJA';}};target.replaceChildren(f);if(['master','financeiro'].includes(profile()?.perfil)){target.append(button('Consultar emissões pendentes',async()=>{const d=modal('Cobranças EJA pendentes'),r=await SE7.api('eja-jobs');if(!r.jobs.length)d.append(E('p','Nenhuma emissão pendente.'));for(const j of r.jobs){const row=E('article');row.className='se7-eja-notice';row.append(E('p','Aluno '+j.studentId+' • parcela '+j.term+' • '+j.state),E('p',j.message||'Aguardando processamento'),button('Abrir situação',()=>openStudent(j.studentId)));d.append(row);}}));}}catch(e){target.replaceChildren(E('p',e.message));}}

function attachMonitor(){
 const tabs=document.getElementById('se7-eja-tabs');if(!tabs||document.getElementById('subeja-monitor'))return;
 const b=E('button','Monitoramento de Avaliações');b.type='button';b.className='subtab-eja-btn px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300';b.setAttribute('role','tab');b.setAttribute('aria-controls','subeja-monitor');b.setAttribute('aria-selected','false');
 const section=E('section');section.id='subeja-monitor';section.className='subeja-content se7-eja-monitor';section.style.display='none';tabs.parentElement.append(section);tabs.append(b);
 b.onclick=e=>{openSubTabEJA(e,'subeja-monitor');void drawMonitor(section);};
}
async function drawMonitor(host){
 if(!['master','secretaria'].includes(profile()?.perfil)){host.replaceChildren(E('p','Acesso restrito ao Master e à Secretaria.'));return;}
 host.replaceChildren();
 const head=E('div');head.className='se7-monitor-heading';const txt=E('p','Situação das provas por aluno e disciplina');const refresh=button('↻ Atualizar',()=>drawMonitor(host));refresh.classList.add('se7-monitor-refresh');head.append(txt,refresh);host.append(head);
 const summary=E('div');summary.className='se7-eja-monitor-stats';const heading=E('h4','Acompanhamento Individual');heading.className='se7-monitor-subheading';const info=E('p','Consultando informações…');info.setAttribute('role','status');const list=E('div');list.className='se7-eja-monitor-list';host.append(summary,heading,info,list);
 const roster=(typeof students!=='undefined'?students:[]).filter(s=>{const c=(typeof courses!=='undefined'?courses:[]).find(c=>c.id===s.courseId);return c&&c.ejaMode!=='modular'&&(s.ejaManaged||s.ejaWorkflow||/^(eja|supletivo)$/i.test(c.nivel||''));});
 let all=[];try{for(let i=0;i<roster.length;i+=30){const r=await SE7.api('eja-monitor',{studentIds:roster.slice(i,i+30).map(s=>s.id)});all.push(...(r.students||[]));}}catch(e){info.textContent='Não foi possível consultar as avaliações: '+e.message;return;}
 info.textContent='';
 for(const [value,title,color] of [[all.length,'Alunos matriculados','#7dd3fc'],[all.filter(s=>s.state==='not_started').length,'Não iniciaram','#fca5a5'],[all.filter(s=>s.state==='in_progress').length,'Em andamento','#fcd34d'],[all.filter(s=>s.state==='finished').length,'Concluíram','#6ee7b7']]){const card=E('article');card.style.setProperty('--se7-stat-color',color);card.append(E('strong',String(value).padStart(2,'0')),E('span',title));summary.append(card);}
 list.replaceChildren();if(!all.length)list.append(E('p','Nenhum aluno com avaliação EJA disponível.'));
 for(const student of all){
  const status=student.state==='finished'?'Concluída':student.state==='in_progress'?'Em andamento':'Não iniciada',color=student.state==='finished'?'#6ee7b7':student.state==='in_progress'?'#fcd34d':'#fca5a5';
  const card=E('article');card.className='se7-eja-monitor-card';
  const top=E('div');top.className='se7-monitor-card-top';const avatar=E('span','👤');avatar.className='se7-monitor-avatar';const details=E('div');details.className='se7-monitor-student-info';details.append(E('strong',student.name||student.code),E('small','Matrícula '+student.code));const flag=E('span',status);flag.className='se7-monitor-status';flag.style.color=color;top.append(avatar,details,flag);
  const bar=E('div');bar.className='se7-eja-monitor-bar';const fill=E('span');fill.style.width=(student.total?Math.round(student.completed/student.total*100):0)+'%';fill.style.background=color;bar.append(fill);
  const foot=E('div');foot.className='se7-monitor-card-foot';foot.append(E('span','Progresso: '+(student.total?Math.round(student.completed/student.total*100):0)+'%'),button('Ver detalhes',async()=>{const d=modal('Acompanhamento da avaliação');d.append(E('h3',student.name),E('p','Situação: '+status),E('p','Último salvamento: '+(student.savedAt?new Date(student.savedAt).toLocaleString('pt-BR'):'Não registrado')));if(student.grade!==null)d.append(E('p','Nota final: '+student.grade+' • '+(student.approved?'Aprovado(a)':'Reprovado(a)')));for(const g of student.subjects){const row=E('article');row.className='se7-eja-monitor-subject';row.append(E('strong',g.name),E('span',g.state==='finished'?'Concluída':g.state==='in_progress'?'Em andamento':'Não iniciada'),E('small',g.answered+' de '+g.total+' questões respondidas'));d.append(row);}}));
  card.append(top,bar,foot);list.append(card);
 }
}

function attachTab(){const tabs=document.getElementById('se7-eja-tabs');if(!tabs||document.getElementById('subeja-financeiro'))return;const b=E('button','Condições financeiras');b.type='button';b.className='subtab-eja-btn px-4 py-2 rounded-xl text-xs font-semibold bg-gray-100 dark:bg-slate-700 text-gray-700 dark:text-gray-300';b.setAttribute('aria-controls','subeja-financeiro');const section=E('section');section.id='subeja-financeiro';section.className='subeja-content';section.style.display='none';tabs.parentElement.append(section);b.onclick=e=>{openSubTabEJA(e,'subeja-financeiro');void drawSettings(section);};tabs.append(b);}
async function refreshNotices(){if(location.pathname.endsWith('/app-financeiro.html'))return;const u=profile();if(noticesBusy||!firebase.auth().currentUser||!['master','secretaria','financeiro'].includes(u?.perfil)||document.visibilityState!=='visible'||Date.now()-lastCheck<60000)return;noticesBusy=true;try{const r=await SE7.api('eja-notifications');notices=r.notifications||[];lastCheck=Date.now();window.dispatchEvent(new CustomEvent('se7:eja-notifications',{detail:{notifications:notices}}));}catch(e){console.warn('Consulta EJA indisponível.',e);}finally{noticesBusy=false;}}

// A tabela de alunos EJA pertence à renderização principal da Matriz.
// Não sobrescrever as colunas Turma e Situação com dados de pagamentos ou agendamento.
window.salvarAgendamentoProvaAluno=studentId=>openStudent(studentId);window.SE7EjaAdmin={newEnrollmentChoice,process,openStudent};attachTab();attachMonitor();setTimeout(refreshNotices,1500);setInterval(refreshNotices,60000);document.addEventListener('visibilitychange',refreshNotices);const original=SE7.api.bind(SE7);SE7.api=async(...args)=>{const r=await original(...args);if(args[0]==='session')queueMicrotask(()=>{attachTab();attachMonitor();void refreshNotices();});return r;};
})();
