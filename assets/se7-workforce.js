import './se7-work-schedule.js?v=1';
import {openWorkforceSheet} from './se7-workforce-sheet.js?v=institucional-20261019';
import {numericMoney} from './se7-remuneration-policy.js';
import './se7-collaborators.js?v=linked-teacher-1';
import {employeeRoles,roleLabels,networkRole,canLinkTeachingProfile} from './se7-collaborator-policy.js?v=workforce-1';
const $=id=>document.getElementById(id),node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
const feedback=node('p');feedback.id='collaborator-save-status';feedback.setAttribute('role','status');feedback.setAttribute('aria-live','polite');feedback.style.cssText='font-size:13px;line-height:1.5;margin:12px 0;white-space:pre-line';let controlStates=[];
function saveStage(text){feedback.style.color='';feedback.textContent=text;}
function saveError(text){feedback.style.color='#f97316';feedback.textContent=text;feedback.scrollIntoView({block:'nearest',behavior:'smooth'});}
function saving(on){const dialog=$('collaborator-editor-modal');dialog.dataset.saving=String(on);if(on){controlStates=[...dialog.querySelectorAll('input,select,button')].map(e=>[e,e.disabled]);for(const [e]of controlStates)e.disabled=true;}else{for(const [e,disabled]of controlStates)if(e.isConnected)e.disabled=disabled;controlStates=[];$('save-collaborator-button').disabled=false;}}
function success(text){let toast=$('workforce-success');if(!toast){toast=node('div');toast.id='workforce-success';toast.setAttribute('role','status');toast.style.cssText='position:fixed;right:24px;top:24px;z-index:10050;padding:16px 22px;border:1px solid #22c55e;border-radius:12px;background:#064e3b;color:white;box-shadow:0 8px 32px #0004';document.body.append(toast);}toast.textContent=text;toast.hidden=false;clearTimeout(success.timer);success.timer=setTimeout(()=>toast.hidden=true,5000);}
function savedRecord(r){if(!r?.collaborator)return;const value={...r.collaborator,id:r.id},old=teachers.find(t=>t.id===r.id);if(old)Object.assign(old,value);else teachers.push(value);render();}
let extra=[],section='staff',payLoaded=true,payVersion=0;
const cargo=$('input-teacher-cargo'),modal=$('collaborator-editor-modal');document.body.append(modal);modal.querySelector('.se7-collaborator-actions').before(feedback);modal.addEventListener('cancel',e=>{if(modal.dataset.saving==='true')e.preventDefault();});
const extraRoot=node('div');extraRoot.className='p-3 border rounded-xl space-y-2';cargo.closest('.grid').after(extraRoot);
const pay=node('section');pay.className='p-3 border rounded-xl space-y-3';pay.innerHTML='<h4 class="font-semibold text-sm">Remuneração</h4><p class="text-xs">O valor é definido no Matriz e utilizado automaticamente pelo Financeiro. Alterações valem a partir da competência escolhida.</p><label class="block text-xs"><input id="worker-pay-enabled" type="checkbox"> Definir / atualizar remuneração</label><div class="grid grid-cols-1 md:grid-cols-3 gap-3"><label class="text-xs"><span id="worker-pay-label">Salário mensal (R$)</span><input id="worker-pay-amount" type="number" min="0.01" step="0.01" class="block w-full p-2 border rounded-lg dark:bg-slate-900"></label><label class="text-xs">Válido a partir da competência<input id="worker-pay-month" type="month" class="block w-full p-2 border rounded-lg dark:bg-slate-900"></label><label id="worker-pay-day-field" class="text-xs">Vencimento no mês seguinte — dia<input id="worker-pay-day" type="number" min="1" max="31" value="10" class="block w-full p-2 border rounded-lg dark:bg-slate-900"></label></div><p id="worker-pay-status" role="status" class="text-xs"></p>';$('se7-collaborator-access').before(pay);
const sharedFields=['cpf','rg','phone','cep','street','number','neighborhood','city','state'];
let selectedCoordinator='';
function coordinatorFor(record){return teachers.find(item=>item.id===record.linkedCoordinatorId);}
function linkedFields(coordinator){
 const name=$('input-teacher-name'),photo=$('input-teacher-photo'),preview=$('teacher-photo-preview');
 name.readOnly=Boolean(coordinator);photo.disabled=Boolean(coordinator);
 for(const field of sharedFields){
  const input=$('collaborator-'+field);
  input.readOnly=Boolean(coordinator);
  if(coordinator)input.value=coordinator[field]||'';
 }
 if(coordinator){
  name.value=coordinator.fullname||'';
  preview.src=coordinator.profilePhoto||'';
  preview.style.display=coordinator.profilePhoto?'block':'none';
 }
}
function coordinatorPicker(){
 const search=node('input'),choices=node('select'),label=node('label','Vincular colaborador existente');
 search.type='search';search.placeholder='Pesquisar coordenador pelo nome ou CPF';search.setAttribute('aria-label',search.placeholder);
 search.className=choices.className='block w-full p-2 border rounded-lg dark:bg-slate-900';
 label.append(choices);
 const normalize=value=>String(value||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
 const populate=()=>{
  const term=normalize(search.value.trim()),digits=term.replace(/\D/g,'');
  const eligible=teachers.filter(item=>item.active!==false&&!item.teachingProfileId&&canLinkTeachingProfile(item)&&
   (normalize(item.fullname).includes(term)||digits&&String(item.cpf||'').replace(/\D/g,'').includes(digits)));
  eligible.sort((a,b)=>String(a.fullname||'').localeCompare(String(b.fullname||''),'pt-BR'));
  choices.replaceChildren(new Option('Selecione um coordenador ou cadastre um docente independente',''));
  for(const item of eligible)choices.add(new Option(item.fullname+' — '+(roleLabels[item.cargo]||item.cargo),item.id));
  if(selectedCoordinator&&!eligible.some(item=>item.id===selectedCoordinator)){
   const item=teachers.find(item=>item.id===selectedCoordinator);
   if(item)choices.add(new Option(item.fullname, item.id));
  }
  choices.value=selectedCoordinator;
 };
 search.oninput=populate;
 choices.onchange=()=>{
  const previous=selectedCoordinator;
  selectedCoordinator=choices.value;
  const coordinator=teachers.find(item=>item.id===selectedCoordinator);
  if(previous!==selectedCoordinator)$('collaborator-contactEmail').value='';
  if(previous&&!coordinator){
   $('input-teacher-name').value='';
   $('input-teacher-formation').value='';
   for(const field of sharedFields)$('collaborator-'+field).value='';
   $('teacher-photo-preview').style.display='none';
  }
  if(coordinator)$('input-teacher-formation').value=coordinator.formation||'';
  linkedFields(coordinator);
 };
 populate();
 extraRoot.append(search,label,node('p','Os dados pessoais vêm da coordenação. Use um e-mail diferente se configurar um login docente.'));
}
function roles(){const r=cargo.value||'Professor';return r==='Professor'?['Professor']:[...new Set([r,...extra.filter(x=>x!=='Professor')])];}
function renderRoles(){extraRoot.replaceChildren(node('h4',section==='teacher'?'Cadastro docente':'Outras funções exercidas'));const teacher=cargo.value==='Professor';for(const o of cargo.options)o.hidden=section==='teacher'?o.value!=='Professor':o.value==='Professor';if(teacher){extraRoot.append(node('p','Professor(a) — curso, polos e hora-aula vinculados nesta ficha.'));
 if(!$('edit-teacher-id').value)coordinatorPicker();
 else if(selectedCoordinator)extraRoot.append(node('p','Dados pessoais vinculados à ficha de coordenação.'));}else for(const [r,label]of Object.entries(roleLabels)){if(r==='Professor'||r===cargo.value)continue;const l=node('label'),c=node('input');l.className='inline-flex items-center gap-2 mr-4 text-xs';c.type='checkbox';c.checked=extra.includes(r);c.onchange=()=>{extra=c.checked?[...new Set([...extra,r])]:extra.filter(x=>x!==r);SE7Collaborators.update();};l.append(c,document.createTextNode(label));extraRoot.append(l);} $('worker-pay-label').textContent=teacher?'Valor da hora-aula (R$)':'Salário mensal total (R$)';$('worker-pay-day-field').hidden=teacher;}
cargo.addEventListener('change',()=>{extra=extra.filter(r=>r!==cargo.value);renderRoles();SE7Collaborators.update();});
function resetPay(){payVersion++;payLoaded=true;$('worker-pay-enabled').checked=false;$('worker-pay-amount').value='';$('worker-pay-month').value=new Date().toISOString().slice(0,7);$('worker-pay-day').value='10';$('worker-pay-status').textContent='Remuneração não configurada. O cadastro pode ser salvo sem valor.';}
async function loadPay(t){resetPay();payLoaded=false;const v=++payVersion;$('worker-pay-status').textContent='Consultando remuneração e vínculos financeiros…';try{const r=await SE7.api('collaborator-remuneration-get',{id:t.id});if(v!==payVersion)return;const history=r.history||[],latest=history.at(-1);$('worker-pay-amount').value=latest?latest.amountCents/100:numericMoney(r.legacyHourly)||r.legacySalary?.amountCents/100||'';$('worker-pay-day').value=latest?.dueDay||r.legacySalary?.dueDay||10;$('worker-pay-status').textContent=latest?'Última configuração: '+latest.from+' — R$ '+(latest.amountCents/100).toLocaleString('pt-BR',{minimumFractionDigits:2})+'. Para mudar, marque a opção e escolha uma competência posterior.':r.legacySalary?'Conta salarial existente encontrada. Será vinculada ao cadastro, preservando os registros.':r.legacyHourly?'Hora-aula atual do Financeiro encontrada. Será preservada nas competências anteriores.':'Remuneração não configurada.';payLoaded=true;}catch(e){if(v===payVersion)$('worker-pay-status').textContent='Não foi possível consultar a remuneração. Feche e abra a ficha novamente. '+e.message;}}
function compensationPayload(){if(!payLoaded)throw Error('Aguarde a consulta da remuneração antes de salvar.');if(!$('worker-pay-enabled').checked)return {};const amount=Number($('worker-pay-amount').value);if(!Number.isFinite(amount)||amount<=0||!$('worker-pay-month').value)throw Error('Confira o valor e a competência da remuneração.');return {compensation:{amountCents:Math.round(amount*100),from:$('worker-pay-month').value,dueDay:cargo.value==='Professor'?10:Number($('worker-pay-day').value)}};}
const edit=SE7Collaborators.edit,reset=SE7Collaborators.reset;SE7Collaborators.edit=t=>{const coordinator=coordinatorFor(t);selectedCoordinator=coordinator?.id||'';linkedFields();section=employeeRoles(t).includes('Professor')?'teacher':'staff';extra=employeeRoles(t).filter(r=>r!==t.cargo);cargo.value=t.cargo||'Professor';renderRoles();edit(t);linkedFields(coordinator);window.SE7WorkSchedule.load(t);void loadPay(t);};SE7Collaborators.reset=()=>{feedback.textContent='';extra=[];selectedCoordinator='';linkedFields();reset();window.SE7WorkSchedule.load({});resetPay();renderRoles();};
const newStaff=window.abrirNovoColaborador;window.abrirNovoColaborador=()=>{section='staff';selectedCoordinator='';linkedFields();newStaff();extra=[];renderRoles();SE7Collaborators.update();};
function button(text,fn,color='blue'){const b=node('button',text);b.type='button';b.className='px-2 py-1 rounded text-xs text-white bg-'+color+'-600';b.onclick=fn;return b;}
function render(){for(const [id,teacher]of [['teachers-list',false],['docentes-list',true]]){const list=$(id);if(!list)continue;list.replaceChildren();const rows=teachers.filter(t=>!t.mergedInto&&!t.deletedAt&&employeeRoles(t).includes('Professor')===teacher).sort((a,b)=>(a.fullname||'').localeCompare(b.fullname||'','pt-BR'));for(const t of rows){const tr=node('tr');tr.className='border-b dark:border-slate-700';const name=node('td');name.className='p-2.5';name.append(node('strong',t.fullname||'Sem nome'),node('p',t.pin||''));const r=node('td');r.className='p-2.5';r.append(node('span',employeeRoles(t).map(x=>roleLabels[x]||x).join(' · ')),node('p',t.active===false?'Inativo':'Ativo'));const info=node('td');info.className='p-2.5';info.append(node('p',t.formation||'Formação não informada'));for(const role of employeeRoles(t)){const ids=t.rolePolos?.[role]||t.poloIds||[];info.append(node('p',(roleLabels[role]||role)+': '+(networkRole(role)?'Todos os polos':ids.map(id=>(window.SE7Polos?.rows()||[]).find(p=>p.id===id)?.name||id).join(', '))));}if(t.courseId)info.append(node('p','Curso: '+(courses.find(c=>c.id===t.courseId)?.name||t.courseId)));const action=node('td');action.className='p-2.5 text-right';action.style.cssText='text-align:right;width:1%;white-space:nowrap;vertical-align:middle';const box=node('div');box.className='flex flex-wrap justify-end gap-2';box.style.cssText='display:flex;justify-content:flex-end;gap:8px;flex-wrap:nowrap;width:max-content;margin-left:auto';box.append(button('Ver',()=>view(t)),button('Editar',()=>editarColaborador(t.id)),button(t.active===false?'Reativar':'Inativar',()=>excluirColaborador(t.id),'amber'),button('Excluir',()=>remove(t),'red'));action.append(box);tr.append(name,r,info,action);list.append(tr);}if(!rows.length){const tr=node('tr'),td=node('td',teacher?'Nenhum docente cadastrado.':'Nenhum colaborador cadastrado.');td.colSpan=4;td.className='p-3 text-center';tr.append(td);list.append(tr);}}}
function dialog(title){const d=node('dialog');d.className='se7-exam-dialog';d.append(node('h3',title),button('Fechar',()=>d.close()));d.onclose=()=>d.remove();document.body.append(d);d.showModal();return d;}
function view(t){
 const coordinator=coordinatorFor(t);
 const record=coordinator?{...t,...Object.fromEntries(sharedFields.map(field=>[field,coordinator[field]])),fullname:coordinator.fullname,profilePhoto:coordinator.profilePhoto,contactEmail:coordinator.contactEmail||t.contactEmail}:t;
 return openWorkforceSheet(record,{institution:globalInstitutionData||{},courses,polos:window.SE7Polos?.rows()||[],onEdit:()=>editarColaborador(t.id)});}
async function remove(t){const d=dialog('Conferir exclusão'),status=node('p','Consultando vínculos no sistema…');d.append(status);try{const p=await SE7.api('collaborator-delete-preview',{id:t.id});status.textContent=p.hasPayments?'Funcionário com vinculação de pagamentos anteriores registrados. Deseja realmente deletar?':'Deseja realmente excluir '+p.name+' do cadastro?';for(const l of p.links)d.append(node('p',l.label+': '+l.count));d.append(node('p','O cadastro sairá das listas e o acesso será bloqueado. Pagamentos, comprovantes e demais históricos serão preservados para consulta. Se preferir manter a ficha na lista, utilize Inativar.'));const check=node('input');check.type='checkbox';const label=node('label',' Confirmo a exclusão deste cadastro.');label.prepend(check);d.append(label);const b=button('Confirmar exclusão',async()=>{if(!check.checked){status.textContent='Marque a confirmação para continuar.';return;}b.disabled=true;b.textContent='Aguarde…';try{await SE7.api('collaborator-delete',{id:t.id,revision:p.revision,confirm:true});d.close();alert('Cadastro excluído da lista. Histórico preservado.');}catch(e){status.textContent=e.message;b.disabled=false;b.textContent='Confirmar exclusão';}},'red');d.append(b);}catch(e){status.textContent=e.message;}}
window.SE7Workforce={saveStage,saveError,saving,success,savedRecord,roles,compensationPayload,render,linkedCoordinatorId:()=>selectedCoordinator,newTeacher(){section='teacher';selectedCoordinator='';linkedFields();newStaff();cargo.value='Professor';extra=[];renderRoles();SE7Collaborators.update();$('collaborator-editor-title').textContent='Cadastrar novo docente';$('save-collaborator-button').textContent='Salvar cadastro';}};resetPay();renderRoles();render();
