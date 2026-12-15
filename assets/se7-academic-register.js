(() => {
 const $=id=>document.getElementById(id);
 const el=(tag,content)=>{const node=document.createElement(tag);if(content!==undefined)node.textContent=content;return node;};
 const timezone='America/Fortaleza';
 const monthFormat=new Intl.DateTimeFormat('pt-BR',{timeZone:'UTC',month:'long',year:'numeric'});
 const dateTime=new Intl.DateTimeFormat('pt-BR',{timeZone:timezone,dateStyle:'short',timeStyle:'short'});
 const localMonth=new Intl.DateTimeFormat('en-CA',{timeZone:timezone,year:'numeric',month:'2-digit'});
 const date=text=>text.split('-').reverse().join('/');
 let mode='',revision=0;
 function polos(){
  const picker=$('academic-register-polo'),old=picker.value;
  const scoped=JSON.parse(sessionStorage.getItem('usuario_logado')||'{}');
  const rows=(window.SE7Polos?.rows()||[]).filter(polo=>scoped.perfil!=='secretaria'||polo.id===scoped.poloId);
  picker.replaceChildren(new Option('Selecione um polo',''));
  for(const row of rows)picker.add(new Option(row.city&&row.city!==row.name?row.name+' — '+row.city:row.name,row.id));
  if(rows.some(row=>row.id===old))picker.value=old;
  else if(rows.length===1)picker.value=rows[0].id;
 }
 function classesForPolo(){
  const group=$('academic-register-class'),old=group.value,polo=$('academic-register-polo').value;
  const available=classes.filter(item=>item.poloId===polo).sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR'));
  group.replaceChildren(new Option('Selecione uma turma',''));
  for(const row of available)group.add(new Option(row.name||row.code||row.id,row.id));
  group.disabled=!polo;
  if(available.some(row=>row.id===old))group.value=old;
 }
 function monthOf(row,kind){
  if(kind==='attendance')return row.originalDate.slice(0,7);
  const parts=Object.fromEntries(localMonth.formatToParts(new Date(row.at)).map(({type,value})=>[type,value]));
  return parts.year+'-'+parts.month;
 }
 function renderSavedGrades(rows){
  const section=el('section');section.className='rounded-xl border dark:border-slate-700 p-3';
  const title=el('h4','Notas salvas por disciplina');title.className='font-bold mb-2';
  section.append(title);
  const list=el('ul');list.className='divide-y dark:divide-slate-700';
  for(const row of rows){
   const item=el('li');item.className='py-2 text-xs break-words';
   const subject=el('strong',row.subject);subject.className='block text-sm';
   item.append(subject,el('p',row.count+' '+(row.count===1?'aluno com nota':'alunos com nota')),
    el('p',row.at?'Último lançamento identificado: '+dateTime.format(new Date(row.at)):'Data do lançamento não registrada'));
   if(row.teacher)item.append(el('p','Professor(es): '+row.teacher));
   list.append(item);
  }
  section.append(list);return section;
 }
 function render(rows,kind,savedGrades){
  const months=new Map();
  for(const row of rows){
   const month=monthOf(row,kind);
   if(!months.has(month))months.set(month,[]);
   months.get(month).push(row);
  }
  const blocks=savedGrades.length?[renderSavedGrades(savedGrades)]:[];
  if(savedGrades.length&&rows.length){const title=el('h4','Histórico de lançamentos');title.className='font-bold';blocks.push(title);}
  for(const [month,entries] of months){
   const section=el('section');section.className='rounded-xl border dark:border-slate-700 p-3 overflow-auto';
   const heading=el('h4',monthFormat.format(new Date(month+'-01T12:00:00Z')));heading.className='font-bold capitalize mb-2';
   const table=el('table');table.className='w-full text-xs text-left';table.dataset.registerKind=kind;
   const head=table.createTHead().insertRow();
   const headers=kind==='attendance'?['Data prevista','Disciplina','Professor','Realização','Registro salvo em']:['Disciplina','Professor','Registrado em','Origem'];
   for(const name of headers){const th=el('th',name);th.scope='col';th.className='p-2';head.append(th);}
   const body=table.createTBody();
   for(const row of entries){
    const tr=body.insertRow();tr.className='border-t dark:border-slate-700';
    const at=row.at?dateTime.format(new Date(row.at)):'Data não registrada';
    const moved=row.actualDate!==row.originalDate;
    const actual=moved?date(row.actualDate)+(row.reason?' · '+row.reason:''):'Sem alteração';
    const cells=kind==='attendance'?[date(row.originalDate),row.subject,row.teacher||'—',actual,at]:[row.subject,row.teacher||'—',at,row.source];
    for(const [index,value] of cells.entries()){
     const td=tr.insertCell();td.className='p-2';
     const label=el('span',headers[index]);label.className='academic-register-mobile-label';
     label.setAttribute('aria-hidden','true');
     td.append(label,el('span',value));
    }
   }
   section.append(heading,table);blocks.push(section);
  }
  $('academic-register-rows').replaceChildren(...blocks);
 }
 function updateLaunch(classId){
  const launch=$('academic-register-launch'),hint=$('academic-grade-launch-status');
  const grades=mode==='grades';
  const group=grades?classes.find(item=>item.id===classId):null;
  const deadline=group?window.SE7ManualGrades?.status(academicCalendars,group.id):null;
  hint.textContent=deadline?.blocked?'Lançamento manual encerrado após o simulado de '+date(deadline.deadline)+'. Use o Corretor de Provas.':'';
  launch.querySelector('span').textContent=grades?'Lançar notas':'Lançar frequência';
  launch.hidden=grades&&(!group||Boolean(deadline?.blocked));
 }
 async function refresh(){
  const poloId=$('academic-register-polo').value,classId=$('academic-register-class').value,kind=mode,next=++revision;
  const status=$('academic-register-status');
  updateLaunch(classId);
  $('academic-register-rows').replaceChildren();
  if(!poloId||!classId){status.textContent='Selecione o polo e a turma.';return;}
  status.textContent='Consultando registros…';
  try{
   const {rows,savedGrades=[]}=await SE7.api('academic-register',{poloId,classId,kind});
   if(next!==revision)return;
   status.textContent=rows.length||savedGrades.length?'':'Nenhum registro encontrado para esta turma.';
   render(rows,kind,savedGrades);
  }catch(error){if(next===revision)status.textContent=error.message;}
 }
 function open(kind){
  mode=kind;
  $('academic-register').hidden=false;
  $('academic-register-title').textContent=kind==='attendance'?'Registro de frequência':'Registro de notas';
  for(const button of document.querySelectorAll('[data-academic-register]')){
   const active=button.dataset.academicRegister===kind;
   button.setAttribute('aria-pressed',String(active));
   button.classList.toggle('ring-2',active);
   button.classList.toggle('ring-sky-300',active);
  }
  polos();classesForPolo();void refresh();
 }
 for(const button of document.querySelectorAll('[data-academic-register]'))button.onclick=()=>open(button.dataset.academicRegister);
 $('academic-register-polo').onchange=()=>{classesForPolo();void refresh();};
 $('academic-register-class').onchange=refresh;
 $('academic-register-launch').onclick=()=>{
  const kind=mode;
  const group=classes.find(item=>item.id===$('academic-register-class').value);
  window.SE7AcademicEntry?.open(kind,group);
  const dialog=$('se7-academic-entry');
  if(dialog?.open)dialog.addEventListener('close',()=>{if(mode===kind)void refresh();},{once:true});
 };
 window.SE7AcademicRegister={open};
})();
