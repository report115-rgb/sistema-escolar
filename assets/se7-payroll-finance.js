import {payrollEditable,payrollDeadline} from './se7-payroll-policy.js';
(()=>{'use strict';let lockTimer;const E=(tag,text)=>{const n=document.createElement(tag);if(text)n.textContent=text;return n;};function selection(){const select=document.getElementById('freq-colab-professor'),month=document.getElementById('freq-colab-mes');if(!select||!month)return;const selected=!!select.value;month.disabled=!selected;const roots=[document.getElementById('freq-resumo-dias')?.closest('.grid'),document.getElementById('freq-pagamento-status')?.parentElement,document.getElementById('freq-colab-tbody')?.closest('.bg-white'),document.getElementById('freq-colab-rates')?.closest('.bg-white')];for(const r of roots)if(r)r.style.display=selected?'':'none';let hint=document.getElementById('freq-select-hint');if(!hint){hint=E('p','Selecione o colaborador para consultar suas competências e registros.');hint.id='freq-select-hint';hint.className='text-xs text-slate-500';select.closest('.grid').after(hint);}hint.hidden=selected;const report=document.querySelector('[onclick="gerarRelatorioFrequenciaColaboradores()"]');if(report)report.disabled=!selected;}
function payment(p,id,month){clearTimeout(lockTimer);let box=document.getElementById('freq-receipt-actions');const host=document.getElementById('freq-pagamento-status')?.parentElement;if(!host)return;if(!box){box=E('div');box.id='freq-receipt-actions';box.className='flex flex-wrap gap-2';host.append(box);}box.replaceChildren();const register=document.getElementById('freq-btn-pagamento'),reverse=document.getElementById('freq-btn-estorno'),locked=!!p&&!payrollEditable(p);if(register)register.style.display=locked?'none':'';if(reverse)reverse.style.display=!locked&&p?.status==='pago'?'inline-block':'none';if(!p)return;const key=pagamentoChave(id,month),button=(label,fn)=>{const b=E('button',label);b.type='button';b.className='se7-eja-button';b.onclick=fn;return b;};if(locked){box.append(button('Ver registro',()=>view(p,key)));if(typeof pagamentoFormulario!=='undefined'&&pagamentoFormulario?.professorId===id&&pagamentoFormulario?.mes===month&&!pagamentoSalvando){const save=document.getElementById('pagamento-btn-salvar');if(save){save.disabled=true;save.textContent='Prazo encerrado';}}return;}const deadline=payrollDeadline(p);if(deadline)lockTimer=setTimeout(()=>window.renderizarPagamentoColaborador?.(),Math.min(2147483647,Math.max(1,deadline-Date.now()+20)));if(p.status!=='pago')return;box.append(button(p.comprovante?'Substituir comprovante':'Anexar comprovante',()=>SE7PayrollReceipt.attach(key,p.revisao,meta=>{p.comprovante=meta;renderizarPagamentoColaborador();})));if(p.comprovante)box.append(button('Ver comprovante',()=>SE7PayrollReceipt.open(key)));box.append(button('Mensagem do pagamento',()=>message(p,key)));}
function view(p,key){const d=E('dialog');d.className='se7-eja-dialog';const h=E('header'),close=E('button','Fechar');close.type='button';close.className='se7-eja-button';close.onclick=()=>d.close();h.append(E('h2','Registro do pagamento'),close);d.append(h);for(const [name,value]of [['Colaborador',p.professorNome],['Competência',p.competencia?.split('-').reverse().join('/')],['Situação',p.status==='pago'?'Pago':'Estornado'],['Valor',(p.valorPagoCentavos/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})],['Método',p.metodo],['Data do pagamento',p.dataPagamento?.split('-').reverse().join('/')],['Registro inicial',p.createdAt?new Date(p.createdAt).toLocaleString('pt-BR',{timeZone:'America/Fortaleza'}):'Não informado']])d.append(E('p',name+': '+(value||'Não informado')));d.append(E('p','Registro disponível somente para consulta após o prazo de 12 horas.'));if(p.comprovante){const b=E('button','Ver comprovante');b.type='button';b.className='se7-eja-button';b.onclick=()=>SE7PayrollReceipt.open(key);d.append(b);}d.onclose=()=>d.remove();document.body.append(d);d.showModal();}

function text(p){const [y,m]=String(p.competencia).split('-').map(Number),month=new Date(Date.UTC(y,m-1,15)).toLocaleDateString('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}),date=String(p.dataPagamento||'').split('-').reverse().join('/'),amount=(p.valorPagoCentavos/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});return `Olá, ${p.professorNome}!\n\nInformamos que o pagamento referente à competência de ${month} foi registrado.\n\nValor: ${amount}\nForma de pagamento: ${p.metodo}\nData do pagamento: ${date}\n\n${p.comprovante?'O comprovante está disponível em “Meus pagamentos” no seu ambiente do professor.\n\n':''}Em caso de dúvidas, entre em contato com o setor financeiro da instituição.`;}
function message(payment,key,warning=''){
 if(!payrollEditable(payment))return view(payment,key);
 const dialog=E('dialog');
 dialog.className='se7-eja-dialog se7-payroll-confirmation';
 dialog.setAttribute('aria-labelledby','se7-payroll-confirmation-title');
 const header=E('header'),identity=E('div');
 const title=E('h2','Pagamento registrado');
 title.id='se7-payroll-confirmation-title';
 const emblem=E('i');
 emblem.className='fa-solid fa-circle-check se7-payroll-confirmation-icon';
 emblem.setAttribute('aria-hidden','true');
 identity.append(emblem,title, E('p',payment.professorNome));
 const close=E('button','Fechar');
 close.type='button';
 close.className='se7-eja-button se7-payroll-secondary';
 close.onclick=()=>dialog.close();
 header.append(identity,close);

 const amount=E('div');
 amount.className='se7-payroll-confirmation-amount';
 amount.append(E('span','Valor pago'),E('strong',(payment.valorPagoCentavos/100).toLocaleString('pt-BR',{style:'currency',currency:'BRL'})));
 const details=E('dl');
 const [year,month]=payment.competencia.split('-').map(Number);
 const reference=new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'}).format(new Date(Date.UTC(year,month-1,15)));
 for(const [label,value] of [
  ['Competência',reference],['Data do pagamento',payment.dataPagamento?.split('-').reverse().join('/')],
  ['Forma de pagamento',payment.metodo],['Comprovante',payment.comprovante?'Anexado':'Sem anexo']
 ]){
  const field=E('div');
  field.append(E('dt',label),E('dd',value||'Não informado'));
  details.append(field);
 }

 const preview=E('details');
 preview.className='se7-payroll-message-preview';
 const area=E('textarea');
 area.value=text(payment);
 area.readOnly=true;area.rows=8;
 area.setAttribute('aria-label','Mensagem para o professor');
 preview.append(E('summary','Ver mensagem para o professor'),area);
 const status=E('p');
 status.className='se7-payroll-confirmation-feedback';
 status.setAttribute('role','status');
 const actions=E('div');
 actions.className='se7-payroll-confirmation-actions';
 const copy=E('button','Copiar mensagem');
 copy.type='button';copy.className='se7-eja-button';
 copy.onclick=async()=>{
  try{await navigator.clipboard.writeText(area.value);status.textContent='Mensagem copiada.';}
  catch{preview.open=true;area.focus();area.select();status.textContent='Texto selecionado. Use a opção Copiar do aparelho.';}
 };
 const report=E('button','Abrir relatório');
 report.type='button';report.className='se7-eja-button se7-payroll-secondary';
 report.onclick=()=>{
  dialog.close();
  document.getElementById('freq-colab-professor').value=payment.professorId;
  document.getElementById('freq-colab-mes').value=payment.competencia;
  renderizarFrequenciaColaboradores();
  gerarRelatorioFrequenciaColaboradores();
 };
 actions.append(copy,report);
 if(payment.comprovante){
  const receipt=E('button','Ver comprovante');
  receipt.type='button';receipt.className='se7-eja-button se7-payroll-secondary';
  receipt.onclick=()=>SE7PayrollReceipt.open(key);
  actions.append(receipt);
 }
 dialog.append(header,amount,details);
 if(warning){
  const notice=E('p',warning);
  notice.className='se7-payroll-confirmation-warning';
  notice.setAttribute('role','status');
  dialog.append(notice);
 }
 dialog.append(preview,actions,status);
 dialog.onclose=()=>dialog.remove();
 document.body.append(dialog);
 dialog.showModal();
}

window.SE7PayrollFinance={selection,payment,message,text,view,isEditable:payrollEditable};for(const event of ['focus','pageshow'])window.addEventListener(event,()=>window.renderizarPagamentoColaborador?.());document.addEventListener('visibilitychange',()=>{if(!document.hidden)window.renderizarPagamentoColaborador?.();});selection();})();
