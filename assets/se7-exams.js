(()=>{const E=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e;},button=(label,fn)=>{const b=E('button',label);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){alert(e.message);}finally{b.disabled=false;}};return b;},input=(type,value='')=>{const n=E('input');n.type=type;n.value=value;return n;},select=(items,value)=>{const n=E('select');items.forEach(([v,s])=>{const o=E('option',s);o.value=v;n.append(o);});if(value!==undefined)n.value=value;return n;},label=(title,node)=>{const l=E('label',title);l.append(node);return l;};let host,catalog,teacherId='',busy=false,appliedRole='',teacherView='profile',loadVersion=0;
function modal(title){const d=E('dialog');d.className='se7-exam-dialog';d.append(E('h3',title));const close=button('Fechar',()=>d.close());d.append(close);d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();return d;}
const date=v=>window.SE7Finance?.dateBR(v)||v,money=v=>window.SE7Finance?.money(v)||String(v/100);
function checkSimulation(exam, listing=catalog) {
 const course=listing.courses.find(item=>item.id===exam.courseId);
 return window.SE7ExamCalendar.simulationReadiness(exam,course?.subjects||[],listing.events||[]);
}
async function finalizeSavedSimulations(listing, version) {
 for(const exam of listing.exams){
  if(version!==loadVersion)return;
  if(exam.state!=='draft'||exam.kind!=='simulation')continue;
  const readiness=checkSimulation(exam,listing);
  if(!readiness.ready)continue;
  try{
   const saved=await SE7.api('exam-save',{...exam,state:'draft',autoFinalizeOnly:true,eventId:readiness.eventId,eventDate:readiness.eventDate});
   Object.assign(exam,saved);
  }catch(error){
   exam.finalizationError=error.message;
  }
 }
}
async function load(){window.SE7Materials?.showExams();if(!host)return;const version=++loadVersion;host.textContent='Consultando avaliações…';try{const listing=await SE7.api('exam-catalog');if(version!==loadVersion)return;catalog=listing;if(appliedRole==='professor'){const uid=typeof perfilVisualizadoMatriz!=='undefined'?perfilVisualizadoMatriz?.id:null;const t=uid?catalog.teachers.find(t=>t.authUid===uid):catalog.teacher;if(!t)throw Error('Conta não vinculada ao cadastro do professor.');catalog={...catalog,role:'professor',teacher:t,teachers:[t],courses:catalog.courses.filter(c=>c.id===t.courseId),classes:catalog.classes.filter(c=>c.courseId===t.courseId),polos:(catalog.polos||[]).filter(p=>!uid||(perfilVisualizadoMatriz?.poloIds||[]).includes(p.id)),exams:catalog.exams.filter(e=>e.teacherId===t.id&&(!uid||(perfilVisualizadoMatriz?.poloIds||[]).includes(e.poloId)))};}if(appliedRole==='secretaria'){const emulatedPoloId=typeof perfilVisualizadoMatriz!=='undefined'?perfilVisualizadoMatriz?.poloId:null;const authorizedPolos=catalog.polos||[];const poloId=emulatedPoloId||((authorizedPolos.length===1)?authorizedPolos[0].id:null);if(!poloId)throw Error('Secretária sem polo vinculado. Confira o cadastro do colaborador.');const polos=(catalog.polos||[]).filter(p=>p.id===poloId);if(!polos.length)throw Error('Polo da secretária não encontrado.');catalog={...catalog,role:'secretaria',polos,teachers:(catalog.teachers||[]).filter(t=>(t.poloIds||[]).includes(poloId)),classes:(catalog.classes||[]).filter(g=>g.poloId===poloId),events:(catalog.events||[]).filter(e=>e.poloId===poloId),exams:(catalog.exams||[]).filter(e=>e.poloId===poloId)};catalog.courses=(catalog.courses||[]).filter(c=>catalog.classes.some(g=>g.courseId===c.id));teacherId='';}if(catalog.teacher)teacherId=catalog.teacher.id;if(typeof perfilVisualizadoMatriz!=='undefined'&&perfilVisualizadoMatriz?.perfil==='professor'){const t=catalog.teachers.find(t=>t.authUid===perfilVisualizadoMatriz.id);if(t)teacherId=t.id;}host.replaceChildren();heading(catalog.role==='professor'?(teacherView==='profile'?'Meu cadastro':teacherView==='exams'?'Minhas avaliações':teacherView==='frequency'?'Minha frequência':'Meus pagamentos'):'Apostilas e Avaliações');if(catalog.role==='professor'){teacherNavigation();if(teacherView==='profile'){profile();return;}if(teacherView!=='exams'){await point(teacherView,host);return;}}const controls=E('div');controls.className='se7-exam-actions';if(['master','secretaria'].includes(catalog.role)){controls.append(button('Nova prova / simulado',()=>editor()));}if(['master','secretaria'].includes(catalog.role))controls.append(button('Corrigir cartão-resposta',openCorrector));if(catalog.role==='master')controls.append(button('Simulação do PDF e cartão',()=>simulation()));if(catalog.role==='master')controls.append(button('Atualizar',load));if(['master','secretaria'].includes(catalog.role))controls.append(button('Imprimir provas',()=>selectExamForPrinting()));if(catalog.role!=='professor')host.append(controls);
await finalizeSavedSimulations(catalog,version);
if(version!==loadVersion)return;
if(catalog.role==='secretaria')host.append(E('h3','Provas disponíveis para impressão'),E('p','Selecione uma avaliação para conferir os horários de liberação e encerramento da impressão.'));if(catalog.role==='professor')host.append(E('p','As avaliações finalizadas ficam disponíveis para consulta.'));const filters=E('div');filters.className='se7-exam-grid se7-exam-list-filters';const secretaryPolo=catalog.role==='secretaria'?catalog.polos[0]?.id:'';const pf=select([...(secretaryPolo?[]:[['','Todos os polos']]),...(catalog.polos||[]).map(p=>[p.id,p.name])],secretaryPolo||window.SE7Polos?.current()||'');if(secretaryPolo)pf.disabled=true;pf.id='se7-exam-filter-polo';filters.append(pf);const tf=select([['','Todos os professores'],...(catalog.teachers||[]).map(t=>[t.id,t.fullname])],teacherId),gf=select([['','Todas as turmas'],...catalog.classes.map(g=>[g.id,g.name])]),sf=select([['','Todas as disciplinas'],...catalog.courses.flatMap(c=>(c.subjects||[]).map(s=>[String(s.id),s.name]))]);tf.id='se7-exam-filter-teacher';gf.id='se7-exam-filter-group';if(['master','secretaria'].includes(catalog.role))filters.append(tf);filters.append(gf,sf);host.append(filters);const list=E('div');list.id='se7-exam-print-list';list.tabIndex=-1;host.append(list);const render=()=>{list.replaceChildren();const es=catalog.exams.filter(e=>(!pf.value||e.poloId===pf.value)&&(!tf.value||e.teacherId===tf.value)&&(!gf.value||e.classId===gf.value)&&(!sf.value||!e.questions||e.questions.some(q=>q.subjectId===sf.value)));if(!es.length)list.append(E('p','Nenhuma avaliação encontrada.'));for(const e of es){const c=E('article');c.className='se7-exam-card se7-assessment-card';
const details=E('div');details.className='se7-assessment-details';
const actions=E('div');actions.className='se7-assessment-actions';
c.append(details,actions);
const title=E('h3',e.title+' — '+e.semester);
const status=E('span',e.closedAt?'Avaliação finalizada':e.state==='final'?'Avaliação pronta':e.kind==='simulation'?'Avaliação não pronta para envio':'Em elaboração');
status.className='se7-assessment-badge '+(e.state==='final'?'is-ready':'is-pending');
const metadata=E('dl');
metadata.className='se7-assessment-metadata';
for(const [name,value] of [
 ['Polo',e.poloName||(catalog.polos||[]).find(p=>p.id===e.poloId)?.name||'Polo não definido'],
 ['Turma',e.className],['Data da prova',e.eventDate?date(e.eventDate):'Data não vinculada'],
 ['Docente',e.teacherName]
]){const field=E('div');field.append(E('dt',name),E('dd',value||'—'));metadata.append(field);}
details.append(status,title,metadata);
if(e.state==='draft'){const editorInfo=E('p','Última edição por: '+(e.lastEditorName||'Usuário não identificado')+(e.updatedAt?' • '+new Date(e.updatedAt).toLocaleString('pt-BR'):''));editorInfo.style.cssText='margin:0;line-height:1.35;font-size:12px;opacity:.85';details.append(editorInfo);}if(!e.closedAt&&['master','professor','secretaria'].includes(catalog.role))actions.append(button(e.state==='draft'?'Editar prova':'Editar questões',async()=>{const full=await SE7.api('exam-get',{id:e.id});if(full.closedAt){await load();return;}await editor(full);}));if(e.state==='draft'&&['master','professor','secretaria'].includes(catalog.role))actions.append(button('Excluir',async()=>{const message='Excluir definitivamente este rascunho?\n\n'+e.title+' — '+(e.questions||[]).length+' questão(ões).\n\nEsta ação não poderá ser desfeita. Confira se é o registro com apenas uma questão.';if(!confirm(message))return;const typed=prompt('Para confirmar a exclusão, digite EXCLUIR:');if(typed!=='EXCLUIR')return;await SE7.api('exam-delete',{id:e.id,revision:e.revision});await load();}));if(e.state==='draft'&&['master','professor','secretaria'].includes(catalog.role)){if(e.kind==='simulation'){
const readiness=checkSimulation(e);
const reasons=[...readiness.reasons,...(e.finalizationError?[e.finalizationError]:[])];
if(reasons.length||readiness.pending.length){
 const pending=E('details');
 pending.style.cssText='margin:4px 0 0;font-size:.875rem;line-height:1.45';
 pending.open=true;
 pending.append(E('summary','Pendências'));
 const list=E('ul');
 list.style.cssText='margin:6px 0 0;padding-left:1.25rem;list-style:disc';
 for(const reason of reasons)list.append(E('li',reason));
 for(const {subject,details} of readiness.pending){
  const row=E('li');
  row.append(E('strong',subject));
  const fields=E('ul');
  for(const message of details)fields.append(E('li',message));
  row.append(fields);
  list.append(row);
 }
 pending.append(list);
 details.append(pending);
}
}else{
const qs=e.questions||[];
const finalize=button('Finalizar para impressão',async()=>{
 const full=await SE7.api('exam-get',{id:e.id});
 if(!confirm('Finalizar esta avaliação para impressão?'))return;
 await SE7.api('exam-save',{...full,state:'final'});await load();
});
finalize.disabled=!qs.length||!e.eventId||!e.eventDate||!qs.every(window.SE7ExamCalendar.completeQuestion);
actions.append(finalize);
}}if(['master','secretaria'].includes(catalog.role)){if(e.state==='final'){const printButton=button('Imprimir prova + cartão',()=>print(e));printButton.className='se7-assessment-primary';actions.prepend(printButton);if(['master','secretaria'].includes(catalog.role))actions.append(button('Painel de correção',()=>progress(e)));}}list.append(c);}};const syncFilters=changed=>{const refill=(n,items,empty)=>{const prior=n.value;n.replaceChildren(new Option(empty,''));for(const [id,name]of items)n.add(new Option(name,id));n.value=items.some(([id])=>id===prior)?prior:'';};if(changed==='polo')tf.value='';refill(tf,(catalog.teachers||[]).filter(t=>!pf.value||(t.poloIds||[]).includes(pf.value)).map(t=>[t.id,t.fullname]),'Todos os professores');const teacher=(catalog.teachers||[]).find(t=>t.id===tf.value);if(changed==='polo'||changed==='teacher')gf.value='';refill(gf,catalog.classes.filter(g=>(!pf.value||g.poloId===pf.value)&&(!teacher||g.courseId===teacher.courseId)).map(g=>[g.id,g.name+' — '+((catalog.polos||[]).find(p=>p.id===g.poloId)?.name||g.poloName||'')]),'Todas as turmas');teacherId=tf.value;render();};pf.onchange=()=>syncFilters('polo');tf.onchange=()=>syncFilters('teacher');[gf,sf].forEach(n=>n.onchange=render);syncFilters();}catch(e){host.textContent=e.message;if(String(e.message).includes('vinculada'))host.append(E('p','Solicite ao master o vínculo entre seu UID de acesso, cadastro de colaborador e curso.'));}}
async function verify(){const d=modal('Validar prova nominal'),file=input('file');file.accept='image/*';file.setAttribute('capture','environment');const qr=input('text');d.append(label('Foto da folha ou cartão',file),label('Ou cole o conteúdo do QR Code',qr));file.onchange=async()=>{try{const p=await SE7OMR.photo(file.files[0]);qr.value=p.qr.data;}catch(e){alert(e.message);}};d.append(button('Conferir registro original',async()=>{const r=await SE7.api('exam-verify',{qr:qr.value});d.append(E('p','Documento registrado: '+r.studentName+' • '+r.title+' • '+r.semester+' • '+date(r.eventDate)+' • '+r.page));}));}
async function bind(preselect=''){if(!catalog)catalog=await SE7.api('exam-catalog');const d=modal('Vincular professora já cadastrada'),t=select(catalog.teachers.map(t=>[t.id,t.fullname]),preselect||teacherId),course=select(catalog.courses.map(c=>[c.id,c.name])),mode=select([['create','Criar conta com e-mail e senha inicial'],['existing','Vincular conta existente pelo UID']]),email=input('email'),pass=input('password'),uid=input('text');d.append(E('p','O cadastro do colaborador é mantido. O curso será usado automaticamente no ambiente do professor.'),label('Colaborador',t),label('Curso ministrado',course),label('Acesso',mode),label('E-mail',email),label('Senha inicial (mínimo 8 caracteres)',pass),label('UID do Firebase Authentication (conta existente)',uid));const campusChoices=(catalog.polos||[]).map(p=>{const n=input('checkbox');d.append(label('Polo: '+p.name,n));return {id:p.id,n};});d.append(button('Salvar vínculo de acesso',async()=>{await SE7.api('exam-bind',{poloIds:campusChoices.filter(p=>p.n.checked).map(p=>p.id),teacherId:t.value,courseId:course.value,...(mode.value==='create'?{email:email.value,password:pass.value}:{uid:uid.value})});d.close();alert('Acesso vinculado. A professora entra no Matriz com o e-mail e a senha da conta.');await load();}));}
async function editor(e={}){
 if(!e.id)e={...e,id:crypto.randomUUID()};
 if(!catalog)catalog=await SE7.api('exam-catalog');
 const d=modal(e.revision?'Editar avaliação':'Nova avaliação'),own=catalog.role==='professor',masterNew=['master','secretaria'].includes(catalog.role)&&!e.revision;
 const teachers=(own?[catalog.teacher]:catalog.teachers||[]).filter(t=>t?.courseId);
 if(!teachers.length){d.append(E('p','Vincule o curso e os polos do professor antes de criar a avaliação.'));return;}
 const original=teachers.find(t=>t.id===e.teacherId)||(own?catalog.teacher:null);
 const courses=(catalog.courses||[]).filter(c=>teachers.some(t=>t.courseId===c.id));
 const courseSelect=select([['','Selecione o curso'],...courses.map(c=>[c.id,c.name])],original?.courseId||e.courseId||'');
 const teacherSelect=select([]),campus=select([]),group=select([]),subjects=select([]),mainSubject=select([]);const C=window.SE7ExamCalendar;
 courseSelect.id='se7-exam-course';teacherSelect.id='se7-exam-teacher';campus.id='se7-exam-polo';group.id='se7-exam-group';subjects.id='se7-exam-subject';
 courseSelect.disabled=teacherSelect.disabled=own||Boolean(e.revision);
 const kind=select([['single','Prova única'],['simulation','Simulado']],e.kind||'simulation'),title=input('text',e.title||'Simulado Avaliativo Final de Semestre'),semester=select([]),event=select([]),eventDate=select([]),poloNote=E('small');
 kind.id='se7-exam-kind';semester.id='se7-exam-semester';mainSubject.id='se7-exam-main-subject';event.id='se7-exam-event';eventDate.id='se7-exam-date';title.id='se7-exam-title';title.readOnly=true;d.classList.add('se7-exam-editor');const editorHeading=d.querySelector('h3');const editorClose=[...d.children].find(node=>node.tagName==='BUTTON'&&node.textContent.trim()==='Fechar');if(editorHeading&&editorClose){const header=E('div');header.className='se7-exam-editor-header';header.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:16px;width:100%;margin-bottom:16px';editorHeading.style.margin='0';editorClose.style.marginLeft='auto';header.append(editorHeading,editorClose);d.prepend(header);}const grid=E('div');grid.className='se7-exam-grid se7-exam-form-grid';const poloField=label('Polo da avaliação',campus);poloField.append(poloNote);
 const subjectField=label('Disciplina / título da prova',mainSubject),titleField=label('Título da avaliação',title),questionField=label('Disciplina para adicionar questões',subjects),scheduleNote=E('p');subjectField.className=titleField.className='se7-exam-form-wide';scheduleNote.className='se7-exam-schedule-note se7-exam-form-wide';scheduleNote.setAttribute('role','status');
 grid.append(...(own?[label('Curso',courseSelect),label('Professor(a)',teacherSelect),poloField]:[poloField,label('Professor(a)',teacherSelect),label('Curso',courseSelect)]),label('Turma',group),label('Tipo de avaliação',kind),label('Semestre',semester),subjectField,titleField,label('Evento do calendário',event),label('Data da avaliação',eventDate),scheduleNote);
 d.append(grid,E('p','As informações da avaliação são vinculadas ao calendário. As questões são salvas automaticamente.'),questionField);
 let course=null,t=null,lastCourse=courseSelect.value,questions=(e.questions||[]).map(q=>({...q,options:[...q.options]}));
 const rows=E('div');rows.className='se7-exam-questions';let activeSubjectId='';let autoTimer=null,autoSaving=false,autoQueued=false;const questionStatus=E('p');questionStatus.setAttribute('role','status');
 const fill=(node,items,placeholder,value='')=>{node.replaceChildren();if(placeholder!==null)node.add(new Option(placeholder,''));for(const [id,name]of items)node.add(new Option(name,id));node.value=value;};
 const updateDates=(initial=false)=>{const ev=(catalog.events||[]).find(ev=>ev.id===event.value),info=C.assessmentDate(ev,initial?e.eventDate:eventDate.value);fill(eventDate,info.dates.map(dt=>[dt,date(dt)]),info.dates.length===1?null:info.dates.length?'Selecione a data do evento':'Aguardando evento',info.value);eventDate.disabled=info.dates.length<=1;};
 const updateSchedule=(initial=false)=>{
  const subject=kind.value==='single'?course?.subjects?.find(s=>String(s.id)===mainSubject.value):null;
  const params={classId:group.value,courseId:course?.id,kind:kind.value,subject};
  const cal=kind.value==='simulation'?C.assessmentEvents(catalog.events||[],params):catalog.events||[];
  let sems=group.value?C.semesterOptions(cal,{...params,subject}):[];
  if(!sems.length&&group.value){const fallback=C.calendarSemester((catalog.classes||[]).find(g=>g.id===group.value)?.semestre);if(fallback)sems=[fallback];}
  const preferred=C.calendarSemester(initial?e.semester:semester.value)||C.calendarSemester((catalog.classes||[]).find(g=>g.id===group.value)?.semestre);
  fill(semester,sems.map(v=>[v,v]),sems.length===1?null:'Selecione o semestre',sems.includes(preferred)?preferred:sems.length===1?sems[0]:'');semester.disabled=sems.length<=1;
  const events=semester.value&&(kind.value==='simulation'||subject)?C.assessmentEvents(catalog.events||[],{...params,semester:semester.value}):[];
  const prior=initial?e.eventId:event.value,chosen=events.some(ev=>ev.id===prior)?prior:events.length===1?events[0].id:'';
  fill(event,events.map(ev=>[ev.id,(kind.value==='single'?'Prova • '+subject.name:'Simulado')+' • '+(ev.dates||[]).map(date).join(', ')]),events.length===1?null:events.length?'Selecione o evento':'Nenhum evento correspondente',chosen);event.disabled=events.length<=1;updateDates(initial);
  title.value=kind.value==='simulation'?'Simulado Avaliativo Final de Semestre':subject?.name||'';subjectField.hidden=kind.value!=='single';titleField.hidden=kind.value!=='simulation';questionField.hidden=kind.value!=='simulation';
  const offered=C.semesterSubjects(course?.subjects||[],catalog.events||[],{classId:group.value,courseId:course?.id,semester:semester.value}),old=subjects.value;
  fill(subjects,offered.map(s=>[String(s.id),s.name]),null,offered.some(s=>String(s.id)===old)?old:String(offered[0]?.id||''));subjects.disabled=!course||!offered.length;
  scheduleNote.textContent=!group.value?'Selecione a turma para consultar o calendário.':!events.length?'Cadastre no calendário um evento de '+(kind.value==='single'?'prova para esta disciplina':'simulado')+' neste semestre. O rascunho pode ser salvo.':events.length>1?'Há mais de um evento correspondente. Escolha qual avaliação será utilizada.':eventDate.value?'Evento, semestre e data identificados no calendário.':'Escolha uma das datas cadastradas neste evento.';
 };
 const updateGroups=(initial=false)=>{const prior=initial?e.classId:group.value;const groups=(catalog.classes||[]).filter(g=>g.courseId===course?.id&&g.poloId===campus.value);fill(group,groups.map(g=>[g.id,g.name+' — '+((catalog.polos||[]).find(p=>p.id===g.poloId)?.name||g.poloName||'')]),'Selecione a turma',groups.some(g=>g.id===prior)?prior:'');group.disabled=!campus.value;updateSchedule(initial);};
 const updateTeacher=(initial=false)=>{
  t=teachers.find(x=>x.id===teacherSelect.value&&x.courseId===courseSelect.value)||null;
  const ids=new Set(t?.poloIds||[]),available=(catalog.polos||[]).filter(p=>ids.has(p.id)&&p.active!==false);
  if(available.length===1){fill(campus,available.map(p=>[p.id,p.name]),null,available[0].id);campus.disabled=true;poloNote.textContent='Polo definido automaticamente pelo vínculo do professor.';}
  else{fill(campus,available.map(p=>[p.id,p.name]),t?'Selecione o polo':'Selecione o professor',initial&&available.some(p=>p.id===e.poloId)?e.poloId:'');campus.disabled=!t||!available.length;poloNote.textContent=t?(available.length?'Escolha um dos polos vinculados ao professor.':'O Master precisa vincular este professor a um polo.'):'Escolha o curso e o professor.';}
 updateGroups(initial);};
 const updateCourse=(initial=false)=>{
  course=courses.find(c=>c.id===courseSelect.value)||null;
  const eligible=teachers.filter(x=>x.courseId===course?.id),chosen=initial&&eligible.some(x=>x.id===original?.id)?original.id:eligible.length===1?eligible[0].id:'';
  fill(teacherSelect,eligible.map(x=>[x.id,x.fullname]),'Selecione o professor',chosen);teacherSelect.disabled=own||Boolean(e.revision)||!course;
  const groups=(catalog.classes||[]).filter(g=>g.courseId===course?.id);fill(group,groups.map(g=>[g.id,g.name]),'Selecione a turma',initial&&groups.some(g=>g.id===e.classId)?e.classId:'');group.disabled=!course;
  const unique=[...new Set(questions.map(q=>q.subjectId))];const selected=initial?String(e.subjectId|| (unique.length===1?unique[0]:'')||''):'';fill(mainSubject,(course?.subjects||[]).map(s=>[String(s.id),s.name]),'Selecione a disciplina',selected||((course?.subjects||[]).length===1?String(course.subjects[0].id):''));mainSubject.disabled=!course;
  updateTeacher(initial);updateSchedule(initial);
 };
 courseSelect.onchange=()=>{if(questions.length&&courseSelect.value!==lastCourse){courseSelect.value=lastCourse;alert('As questões já estão vinculadas ao curso escolhido. Para mudar o curso, remova as questões ou crie outra avaliação.');return;}lastCourse=courseSelect.value;updateCourse();};
 teacherSelect.onchange=()=>updateTeacher();campus.onchange=()=>updateGroups();
 group.onchange=()=>{semester.value='';event.value='';updateSchedule();};semester.onchange=()=>{event.value='';updateSchedule();};event.onchange=()=>{updateDates();scheduleNote.textContent=eventDate.value?'Data identificada no calendário.':'Selecione uma das datas cadastradas no evento.';};mainSubject.onchange=()=>{const ids=[...new Set(questions.map(q=>q.subjectId))];if(questions.length&&ids.some(id=>id!==mainSubject.value)){mainSubject.value=ids.length===1?ids[0]:'';alert('As questões existentes pertencem a outra disciplina. Remova essas questões antes de mudar a disciplina da prova.');return;}semester.value='';event.value='';updateSchedule();};
 let previousKind=kind.value;const updateKind=()=>{const ids=[...new Set(questions.map(q=>q.subjectId))];if(kind.value==='single'&&ids.length>1){kind.value=previousKind;alert('A prova única aceita somente uma disciplina. Mantenha o simulado ou remova as questões das outras disciplinas.');return;}previousKind=kind.value;if(kind.value==='single'&&ids.length===1)mainSubject.value=ids[0];semester.value='';event.value='';updateSchedule();};kind.onchange=updateKind;
 const draw=()=>{questionStatus.textContent='Questões cadastradas: '+questions.length+' de 35.';if(masterNew){campus.disabled=questions.length>0;teacherSelect.disabled=questions.length>0||!campus.value;}rows.replaceChildren();let localQuestionNumber=0;questions.forEach((q,i)=>{if(activeSubjectId&&String(q.subjectId)!==activeSubjectId)return;localQuestionNumber++;const c=E('section');c.className='se7-exam-card';c.append(E('strong',localQuestionNumber+'. '+q.subjectName));const prompt=E('textarea');prompt.value=q.text;prompt.oninput=()=>{q.text=prompt.value;queueAutoSave();};c.append(label('Pergunta',prompt));q.options.forEach((a,j)=>{const inp=input('text',a);inp.oninput=()=>{q.options[j]=inp.value;queueAutoSave();};c.append(label(String.fromCharCode(65+j),inp));});const correct=select([['','Selecione a correta'],...['A','B','C','D','E'].map((v,j)=>[String(j),v])],q.correct==null?'':String(q.correct));correct.onchange=()=>{q.correct=correct.value===''?undefined:Number(correct.value);queueAutoSave();};const fixed=input('checkbox');fixed.checked=q.fixed;fixed.onchange=()=>{q.fixed=fixed.checked;queueAutoSave();};c.append(label('Gabarito privado',correct),label('Manter ordem da questão e alternativas',fixed),button('Remover questão',()=>{questions.splice(i,1);draw();queueAutoSave();}));rows.append(c);});};
 const updateMasterContext=()=>{const previous=teacherSelect.value,eligible=teachers.filter(t=>(t.poloIds||[]).includes(campus.value));fill(teacherSelect,eligible.map(t=>[t.id,t.fullname]),'Selecione o professor',eligible.some(t=>t.id===previous)?previous:'');teacherSelect.disabled=!campus.value; t=eligible.find(t=>t.id===teacherSelect.value)||null;course=courses.find(c=>c.id===t?.courseId)||null;courseSelect.value=course?.id||'';courseSelect.disabled=true;const prior=mainSubject.value;fill(mainSubject,(course?.subjects||[]).map(s=>[String(s.id),s.name]),'Selecione a disciplina',prior);mainSubject.disabled=!course;updateGroups();poloNote.textContent='Selecione o polo e o professor. O curso será identificado pelo cadastro do professor.';};
 if(masterNew){fill(campus,(catalog.polos||[]).filter(p=>p.active!==false).map(p=>[p.id,p.name]),'Selecione o polo');campus.disabled=false;campus.onchange=()=>{teacherSelect.value='';group.value='';updateMasterContext();};teacherSelect.onchange=()=>{group.value='';updateMasterContext();};updateMasterContext();}else updateCourse(true);draw();
 const addQuestion=()=>{if(!course||!t)throw Error('Escolha o curso e o professor.');if(!campus.value)throw Error('Defina o polo da avaliação.');if(questions.length>=35)throw Error('O cartão de uma página aceita até 35 questões.');const sub=course.subjects?.find(x=>String(x.id)===activeSubjectId);if(!sub)throw Error('Selecione uma disciplina válida.');questions.push({id:crypto.randomUUID(),subjectId:String(sub.id),subjectName:sub.name,text:'',options:['','','','',''],correct:undefined,fixed:false});draw();queueAutoSave();};
const subjectSummary=E('div');subjectSummary.className='se7-exam-questions';const existingPanel=E('section');existingPanel.className='se7-exam-card';if(e.revision){d.insertBefore(existingPanel,grid);grid.hidden=true;questionField.hidden=true;}const updateSummary=()=>{subjectSummary.replaceChildren();if(e.revision)existingPanel.replaceChildren();const required=kind.value==='simulation'?C.semesterSubjects(course?.subjects||[],catalog.events||[],{classId:group.value,courseId:course?.id,semester:semester.value}):course?.subjects?.filter(x=>String(x.id)===mainSubject.value)||[];const registered=required.filter(sub=>questions.some(q=>String(q.subjectId)===String(sub.id)));const pending=required.filter(sub=>!registered.includes(sub));const section=(heading,items,action)=>{const h=E('h3',heading);const wrap=E('div');wrap.style.cssText='display:grid;grid-template-columns:1fr;gap:10px;margin:12px 0 22px';for(const sub of items){const n=questions.filter(q=>String(q.subjectId)===String(sub.id)&&C.completeQuestion(q)).length;const line=E('div');line.style.cssText='display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;padding:12px;border:1px solid #44729a66;border-radius:12px';const info=E('div');info.append(E('strong',sub.name),E('p',n+' de 5 questões completas'));const actions=E('div');actions.style.cssText='display:flex;align-items:center;gap:8px;flex-wrap:wrap';if(action==='Editar questões')actions.append(button('Ver',()=>{const preview=modal('Visualizar prova — '+sub.name);preview.classList.add('se7-exam-subject-modal');const close=preview.querySelector('button');const heading=preview.querySelector('h3');const header=E('div');header.className='se7-exam-subject-header';header.append(heading,close);preview.prepend(header);const sheet=E('div');sheet.className='se7-exam-subject-scroll';sheet.style.cssText='background:#fff;color:#182a3d;padding:22px;border-radius:12px;line-height:1.6;max-height:65vh;overflow:auto';sheet.append(E('h3',sub.name),E('p','Pré-visualização das questões cadastradas • somente leitura'));questions.filter(q=>String(q.subjectId)===String(sub.id)).forEach((q,i)=>{const item=E('section');item.style.cssText='padding:14px 0;border-bottom:1px solid #d6e0e9';const title=E('strong',(i+1)+'. '+(q.text||'Questão sem enunciado'));title.style.whiteSpace='pre-wrap';item.append(title);(q.options||[]).forEach((option,j)=>{const p=E('p',String.fromCharCode(65+j)+') '+(option||'Alternativa não preenchida'));p.style.cssText='margin:7px 0 0 12px;white-space:pre-wrap';item.append(p);});sheet.append(item);});preview.append(sheet);}));actions.append(button(action,()=>{if(kind.value==='single')mainSubject.value=String(sub.id);else subjects.value=String(sub.id);openSubject();}));line.append(info,actions);wrap.append(line);}if(!items.length)wrap.append(E('p','Nenhuma disciplina nesta seção.'));existingPanel.append(h,wrap);};if(e.revision){section('Disciplinas com questões cadastradas',registered,'Editar questões');section('Disciplinas para cadastrar questões',pending,'Cadastrar questões');}else for(const sub of required){const n=questions.filter(q=>String(q.subjectId)===String(sub.id)).length;subjectSummary.append(E('p',sub.name+' — '+n+' questão(ões)'));}};
const savePayload=()=>({...e,poloId:campus.value,teacherId:t.id,classId:group.value,kind:kind.value,subjectId:kind.value==='single'?mainSubject.value:'',title:title.value,semester:semester.value,eventId:event.value,eventDate:eventDate.value,questions,state:'draft'});
const autoStatus=E('small');autoStatus.className='se7-exam-autosave-status';
const persistDraft=async()=>{if(!t||!campus.value||!group.value||!semester.value)return false;if(autoSaving){autoQueued=true;return false;}autoSaving=true;autoStatus.textContent='Salvando rascunho…';try{const result=await SE7.api('exam-save',savePayload());Object.assign(e,result);autoStatus.textContent=result.state==='final'?'Avaliação pronta':'Rascunho salvo automaticamente';return true;}catch(err){autoStatus.textContent='Não foi possível salvar: '+err.message;return false;}finally{autoSaving=false;if(autoQueued){autoQueued=false;queueAutoSave();}}};
const queueAutoSave=()=>{clearTimeout(autoTimer);autoStatus.textContent='Alterações pendentes…';autoTimer=setTimeout(()=>{void persistDraft();},900);};
const openSubject=()=>{if(!course||!t||!campus.value||!group.value||!semester.value)throw Error('Selecione polo, professor, turma e semestre antes de adicionar questões.');const id=kind.value==='single'?mainSubject.value:subjects.value;const sub=course.subjects?.find(x=>String(x.id)===id);if(!sub)throw Error('Selecione uma disciplina.');activeSubjectId=String(sub.id);const dialog=modal('Questões — '+sub.name);dialog.classList.add('se7-exam-subject-modal');const close=dialog.querySelector('button');const header=E('div');header.className='se7-exam-subject-header';const title=dialog.querySelector('h3');const actions=E('div');actions.className='se7-exam-subject-actions';const add=button('Adicionar questão',()=>{addQuestion();});actions.append(add,close);header.append(title,actions);dialog.prepend(header);const content=E('div');content.className='se7-exam-subject-scroll';dialog.append(autoStatus,questionStatus,content);content.append(rows);draw();let closing=false;const finish=async()=>{if(closing)return;closing=true;close.disabled=true;add.disabled=true;const notice=E('dialog');notice.className='se7-exam-dialog';notice.setAttribute('aria-label','Salvando avaliação');notice.append(E('h3','Aguarde, salvando avaliação…'),E('p','Estamos salvando as questões. Não feche esta página.'));document.body.append(notice);notice.showModal();try{clearTimeout(autoTimer);if(autoSaving){autoQueued=false;while(autoSaving)await new Promise(resolve=>setTimeout(resolve,50));}const ok=await persistDraft();if(ok)dialog.close();else alert('Não foi possível salvar as questões. Confira os dados e tente novamente.');}finally{notice.close();notice.remove();closing=false;close.disabled=false;add.disabled=false;}};close.onclick=()=>{void finish();};dialog.addEventListener('cancel',event=>{event.preventDefault();void finish();});dialog.addEventListener('close',()=>{activeSubjectId='';rows.remove();updateSummary();void load();});};
if(!e.revision)d.append(button('Adicionar questões nesta disciplina',openSubject),subjectSummary);updateSummary();
 const save=async state=>{clearTimeout(autoTimer);if(autoSaving){while(autoSaving)await new Promise(resolve=>setTimeout(resolve,50));}if(!course||!t)throw Error('Escolha o curso e o professor.');if(!campus.value)throw Error('Defina o polo da avaliação.');if(!group.value)throw Error('Selecione a turma.');if(!semester.value)throw Error('Selecione o semestre do calendário.');if(kind.value==='single'&&!mainSubject.value)throw Error('Selecione a disciplina da prova.');const result=await SE7.api('exam-save',{...e,poloId:campus.value,teacherId:t.id,classId:group.value,kind:kind.value,subjectId:kind.value==='single'?mainSubject.value:'',title:title.value,semester:semester.value,eventId:event.value,eventDate:eventDate.value,questions,state});e.id=result.id;e.revision=result.revision;d.close();teacherView='exams';await load();};

 if(e.revision){
  const editCalendar=button('Conferir calendário',()=>{
   grid.hidden=!grid.hidden;
   saveCalendar.hidden=grid.hidden;
  });
  const saveCalendar=button('Salvar vínculo com o calendário',()=>save(e.state==='final'?'final':'draft'));
  saveCalendar.hidden=true;
  d.append(editCalendar,saveCalendar);
 }

}

const examPrintTime=ms=>new Date(ms).toLocaleString('pt-BR',{timeZone:'America/Belem',dateStyle:'short',timeStyle:'short'});
function printStatus(e){if(e.state!=='final')return {allowed:false,title:'Avaliação em elaboração',message:'Finalize a elaboração de todas as questões e disciplinas antes de imprimir.'};const w=window.SE7ExamCalendar.examPrintWindow(e);if(!w)return {allowed:false,title:'Data não definida',message:'Vincule uma data válida do calendário acadêmico antes de imprimir.'};const period='Esta avaliação somente poderá ser impressa a partir de '+examPrintTime(w.start)+' até '+examPrintTime(w.end)+'.';const now=Date.now();if(now<w.start)return {allowed:false,title:'Impressão não autorizada',message:period};if(now>=w.end)return {allowed:false,title:'Impressão não autorizada',message:'O prazo de impressão foi encerrado. '+period+' Solicite autorização da Direção.'};return {allowed:true,title:'Impressão autorizada',message:'Período autorizado: '+examPrintTime(w.start)+' até '+examPrintTime(w.end)+'.'};}
function selectExamForPrinting(){const d=modal('Selecione a prova para imprimir');const exams=(catalog.exams||[]).filter(e=>e.state==='draft'||e.state==='final');if(!exams.length){d.append(E('p','Nenhuma avaliação cadastrada para impressão.'));return;}const picker=select([['','Selecione uma avaliação'],...exams.map(e=>[e.id,e.title+' — '+e.semester+' • '+(e.className||'Turma')+' • '+(e.eventDate?date(e.eventDate):'Sem data')])]);picker.style.cssText='width:100%;margin:12px 0';const message=E('section');message.style.cssText='padding:16px;border:1px solid #9eb6d0;border-radius:12px;margin:12px 0;line-height:1.55';const next=button('Continuar para seleção dos alunos',async()=>{const e=exams.find(v=>v.id===picker.value);if(!e)return;const status=printStatus(e);if(!status.allowed){show();return;}await print(e);d.close();});next.disabled=true;const show=()=>{const e=exams.find(v=>v.id===picker.value);message.replaceChildren();if(!e){message.append(E('p','Escolha uma prova para consultar as regras de impressão.'));next.disabled=true;return;}const status=printStatus(e);message.append(E('h3',status.title),E('p',status.message));next.disabled=!status.allowed;};picker.addEventListener('change',show);d.append(picker,message,next);show();}
async function print(e){
 const status=printStatus(e);
 if(!status.allowed){
  const warning=modal(status.title);
  warning.append(E('p',status.message));
  return;
 }
 const {students}=await SE7.api('exam-roster',{id:e.id,includeAttendance:true,includePrintStatus:true});
 const dialog=modal('Impressão nominal');
 dialog.classList.add('se7-print-dialog');
 const [title,close]=dialog.children;
 title.id='se7-print-title';
 dialog.setAttribute('aria-labelledby',title.id);
 const header=E('header');
 const identity=E('div');
 identity.append(title,E('p',e.title));
 header.append(identity,close);
 const content=E('div');
 content.className='se7-print-body';
 const period=E('p',status.message);
 period.className='se7-print-period';
 content.append(period,E('p','Cada aluno tem uma emissão inicial. Uma nova emissão pela Secretaria exige liberação do Master.'));
 dialog.replaceChildren(header,content);
 if(!students.length){
  content.append(E('p','Nenhum aluno encontrado nesta turma e polo.'));
  return;
 }

 const newVersion=input('checkbox');
 const versionOption=E('label');
 versionOption.className='se7-print-version';
 const versionInfo=E('span');
 versionInfo.append(E('strong','Gerar versão atual'),E('small','Use se a avaliação, o ingresso ou a frequência mudou. Substitua a prova e o cartão anteriores.'));
 versionOption.append(newVersion,versionInfo);
 content.append(versionOption);
 if(e.kind==='simulation')content.append(E('p','Cada prova inclui as disciplinas elegíveis do aluno. A reimpressão usa a versão já emitida.'));

 const roster=E('div');
 roster.className='se7-print-groups';
 content.append(roster);
 const blocked=student=>catalog.role==='secretaria'&&student.issued&&!student.reprintAllowed;
 const chosen=students.map(student=>{
  const checkbox=input('checkbox');
  checkbox.checked=/^ativ/i.test(student.status||'')&&(!student.issued||student.reprintAllowed);
  return {...student,checkbox};
 });
 const footer=E('footer');
 const selectedCount=E('p');
 selectedCount.setAttribute('aria-live','polite');
 const updateCount=()=>{const count=chosen.filter(item=>item.checkbox.checked&&!blocked(item)).length;selectedCount.textContent=count+' de '+chosen.filter(item=>!blocked(item)).length+' disponíveis selecionados';};
 roster.addEventListener('change',()=>{updateCount();printNotice.textContent='';});
 updateCount();
 const printNotice=E('p');
 printNotice.className='se7-print-notice';
 printNotice.setAttribute('role','alert');
 footer.append(selectedCount,printNotice);
 dialog.append(footer);
 const authorizationStatus=E('p');
 authorizationStatus.setAttribute('role','status');
 authorizationStatus.className='se7-print-period';
 authorizationStatus.hidden=true;
 content.append(authorizationStatus);

 function renderGroups(){
  roster.replaceChildren();
  for(const [state,heading] of [
   ['regular',e.kind==='simulation'?'Alunos regulares':'Alunos para impressão'],
   ['authorized','Liberados pela Direção'],
   ['pending','Aguardando autorização'],
   ['review','Cadastro ou calendário a conferir']
  ]){
   const members=chosen.filter(student=>(student.attendanceStatus||'regular')===state);
   if(!members.length)continue;
   const group=E('fieldset');
   group.className='se7-print-students';
   group.append(E('legend',heading));
   const list=E('div');
   list.className='se7-print-roster';
   for(const student of members){
    const row=E('div');
    row.className='se7-print-row';
    const option=E('label');
    student.checkbox.disabled=blocked(student);
    if(student.checkbox.disabled)student.checkbox.checked=false;
    option.append(student.checkbox,E('span',student.name));
    row.append(option);
    if(state==='authorized'||state==='pending'&&student.authorizedCount){
     const badge=E('span',state==='authorized'?'Autorizado':'Autorização parcial');
     badge.className='se7-print-authorized';
     row.append(badge);
    }
    if(state==='pending'){
     if(catalog.role==='master')row.append(button('Autorizar',()=>authorize(student)));
     else row.append(E('span','Pendente'));
    }
    if(student.issued){
     const stateLabel=E('span',student.reprintAllowed?'Uma nova emissão liberada':'Já emitido');
     stateLabel.className='se7-print-authorized';
     row.append(stateLabel);
     if(catalog.role==='master'&&!student.reprintAllowed)row.append(button('Liberar reimpressão',()=>releaseReprint(student)));
     if(blocked(student))row.append(E('small','Nova emissão exige liberação do Master.'));
    }
    list.append(row);
   }
   group.append(list);
   roster.append(group);
  }
 }

 function releaseReprint(student){
  const review=modal('Liberar uma reimpressão');
  const reason=E('textarea');reason.maxLength=300;reason.rows=3;
  review.append(E('p',student.name),E('p','A Secretaria poderá gerar o PDF mais uma vez, dentro do período de impressão.'),
   label('Motivo da liberação',reason),button('Liberar uma vez',async()=>{
    if(!reason.value.trim())throw Error('Informe o motivo da reimpressão.');
    await SE7.api('exam-reprint-authorize',{examId:e.id,studentId:student.id,reason:reason.value.trim()});
    student.reprintAllowed=true;
    renderGroups();
    updateCount();
    review.close();
   }));
 }

 async function authorize(student){
  const payload={examId:e.id,studentId:student.id};
  const {subjects}=await SE7.api('exam-attendance-authorization',payload);
  if(!dialog.open)return;
  const review=modal('Autorizar simulado completo');
  review.append(E('p',student.name));
  const pending=subjects.filter(subject=>!subject.authorized);
  if(!pending.length){
   student.attendanceStatus=subjects.length?'authorized':'regular';
   renderGroups();
   review.append(E('p',subjects.length?'Avaliação autorizada pela Direção.':'Nenhuma disciplina cursada está bloqueada por frequência.'));
   return;
  }
  const list=E('ul');
  for(const subject of subjects)list.append(E('li',subject.name+' — '+(subject.authorized?'Autorizada pela Direção':'Bloqueada por frequência')));
  review.append(list);
  const reason=E('textarea');
  reason.maxLength=300;
  reason.rows=3;
  review.append(E('p','A autorização permite imprimir e corrigir as disciplinas listadas. Os registros de frequência são preservados.'),
   label('Motivo da autorização',reason),button('Autorizar simulado completo',async()=>{
    if(!reason.value.trim())throw Error('Informe o motivo da autorização.');
    const result=await SE7.api('exam-attendance-authorize',{...payload,subjectIds:pending.map(subject=>subject.id),reason:reason.value.trim()});
    if(result.subjects.some(subject=>!subject.authorized))throw Error('Confira novamente as disciplinas bloqueadas.');
    student.attendanceStatus='authorized';
    renderGroups();
    review.close();
    authorizationStatus.textContent='Simulado autorizado para '+student.name+'. Se já houver uma prova parcial, marque “Gerar versão atual” e substitua a prova e o cartão.';
    authorizationStatus.hidden=false;
   }));
 }

 renderGroups();
 const progress=E('p');
 progress.setAttribute('role','status');
 const failures=E('ul');
 failures.className='se7-print-failures';
 content.append(failures);
 footer.append(progress,button('Gerar PDF de provas e cartões',async()=>{
  const selected=chosen.filter(student=>student.checkbox.checked&&!blocked(student));
  printNotice.textContent='';
  if(!selected.length){
   printNotice.textContent=chosen.every(blocked)
    ?'Todos os alunos já tiveram a prova e o cartão emitidos. Solicite uma liberação ao Master.'
    :'Selecione pelo menos um aluno para gerar o PDF.';
   return;
  }
  if(selected.length>100){
   printNotice.textContent='Gere grupos de até 100 alunos.';
   return;
  }
  const sets=[], regenerate=newVersion.checked;
  failures.replaceChildren();
  for(const [index,student] of selected.entries()){
   if(!dialog.open)return;
   const current=printStatus(e);
   if(!current.allowed){
    failures.append(E('li',current.message+' Restam '+(selected.length-index)+' aluno(s) nesta seleção.'));
    break;
   }
   progress.textContent='Preparando '+(index+1)+' de '+selected.length+'…';
   try{
    sets.push(await SE7.api('exam-print',{examId:e.id,studentId:student.id,newVersion:regenerate}));
    student.issued=true;
    student.reprintAllowed=false;
    student.checkbox.checked=false;
   }catch(error){
    failures.append(E('li',student.name+' — '+error.message));
   }
  }
  if(!dialog.open)return;
  progress.textContent=sets.length
   ? sets.length+' de '+selected.length+' aluno(s) incluídos no PDF.'
   : 'Nenhuma prova foi gerada. Confira os motivos abaixo.';
  renderGroups();
  updateCount();
  if(!sets.length)return;
  try{
   await SE7ExamPDF.show(sets);
   if(!failures.children.length)dialog.close();
  }catch{
   progress.textContent='';
   printNotice.textContent='O PDF não abriu. Se os alunos constarem como já emitidos, solicite uma liberação ao Master.';
  }
 }));
}
async function simulation(){const qs=Array.from({length:35},(_,i)=>({subjectId:i<18?'anatomia':'etica',subjectName:i<18?'Anatomia':'Ética',text:'Questão demonstrativa '+(i+1)+': selecione a alternativa correta conforme o conteúdo estudado.',options:['Alternativa de demonstração A.','Alternativa de demonstração B.','Alternativa de demonstração C.','Alternativa de demonstração D.','Alternativa de demonstração E.']}));const inst={logo:'/assets/se7-logo-document.png'};await SE7ExamPDF.show([{institution:inst,version:{id:'SIMULACAO-SEM-VALIDADE',token:'0'.repeat(48),studentName:'Aluno de Demonstração',studentCode:'MAT-DEMO',title:'Simulado Avaliativo Final de Semestre',courseName:'Técnico em Enfermagem',className:'Turma de Demonstração',semester:'2026/2',eventDate:'2026-12-19',teacherName:'Professora de Demonstração',questions:qs}}]);}
const monthName=value=>{const match=/^(\d{4})-(\d{1,2})$/.exec(String(value));const names=['Janeiro','Fevereiro','Março','Abril','Maio','Junho','Julho','Agosto','Setembro','Outubro','Novembro','Dezembro'];return match&&names[Number(match[2])-1]?names[Number(match[2])-1]+' de '+match[1]:String(value);};
async function point(mode='combined',target=null){if(!teacherId&&catalog.role==='master'){const t=catalog.teachers.find(t=>t.courseId);teacherId=t?.id||'';}const r=await SE7.api('exam-point',{teacherId}),d=target||modal('Frequência — '+r.teacher.fullname),months=[...new Set([...(mode==='payments'?[]:r.logs.map(l=>String(l.data||l.date).slice(0,7))),...(mode==='frequency'?[]:r.payments.map(p=>p.competencia))])].sort();if(target)d.replaceChildren(E('h2',mode==='payments'?'Meus pagamentos':'Minha frequência'),...(mode==='frequency'?[]:[E('p',r.teacher.fullname)]));if(mode==='frequency'){const info=E('div');info.className='se7-teacher-frequency-info';const course=catalog.courses.find(c=>c.id===r.teacher.courseId);for(const [name,value]of [['Nome completo',r.teacher.fullname],['Cargo',r.teacher.cargo],['Curso',course?.name],['Identificação',r.teacher.pin]]){const item=E('p');item.append(E('strong',name+': '),document.createTextNode(value||'Não informado'));info.append(item);}d.append(info);}if(!months.length)d.append(E('p',mode==='payments'?'Nenhum pagamento registrado.':mode==='frequency'?'Nenhum ponto registrado.':'Nenhum ponto ou pagamento registrado.'));for(const m of months){const box=E('details'),p=r.payments.find(p=>p.competencia===m);box.append(E('summary',monthName(m)+(mode==='frequency'?'':' — '+(p?.status==='pago'?'Pago':'Pagamento não registrado'))));if(p&&mode!=='frequency')box.append(E('p',(p.status==='pago'?'Pago':'Registro financeiro')+' • '+date(p.dataPagamento)+' • '+p.metodo+' • '+money(p.valorPagoCentavos)));if(p?.comprovante&&mode!=='frequency')box.append(button('Ver comprovante de pagamento',()=>SE7PayrollReceipt.open(p.id)));if(mode==='payments'){d.append(box);continue;}const table=E('table');table.className='se7-exam-table';const header=E('tr');['Data','Turno','Entrada','Saída','Carga horária'].forEach(t=>header.append(E('th',t)));table.append(header);for(const l of r.logs.filter(l=>String(l.data||l.date).startsWith(m)).sort((a,b)=>String(a.data||a.date).localeCompare(String(b.data||b.date))||String(a.entrada||'').localeCompare(String(b.entrada||'')))){const tr=E('tr');const toMin=x=>{const [h,m]=String(x||'').split(':').map(Number);return h*60+m;};const minutes=(toMin(l.saida)-toMin(l.entrada)+1440)%1440;for(const v of [date(l.data||l.date),l.turno,l.entrada,l.saida,Number.isFinite(minutes)?Math.floor(minutes/60)+'h '+String(minutes%60).padStart(2,'0')+'min':'—'])tr.append(E('td',v));table.append(tr);}box.append(table);d.append(box);}}
async function progress(e){
 const [result,roster]=await Promise.all([SE7.api('exam-results',{examId:e.id}),SE7.api('exam-roster',{id:e.id})]);
 const byStudent=new Map(result.results.map(item=>[item.studentId,item]));
 const corrected=new Set(byStudent.keys());
 const pendingReview=result.results.filter(item=>!item.confirmedReadAt);
 const complete=roster.students.filter(student=>corrected.has(student.id)).length;
 const total=roster.students.length;
 const dialog=modal('Correção da turma');
 dialog.classList.add('se7-correction-dialog');
 const [title,close]=dialog.children;
 title.id='se7-correction-heading';
 dialog.setAttribute('aria-labelledby',title.id);
 const header=E('header');header.className='se7-correction-header';
 const identity=E('div');
 const classInfo=E('p',[e.className,e.poloName].filter(Boolean).join(' · '));
 classInfo.className='se7-correction-class';
 identity.append(title,E('p',e.title),classInfo);
 header.append(identity,close);
 const summary=E('dl');summary.className='se7-correction-summary';
 for(const [name,value,tone] of [['Alunos',total,'total'],['Corrigidos',complete,'done'],['Pendentes',total-complete,'pending'],['A conferir',pendingReview.length,'pending']]){
  const item=E('div');item.dataset.tone=value?tone:'neutral';
  item.append(E('dt',name),E('dd',String(value)));summary.append(item);
 }
 const body=E('div');body.className='se7-correction-body';
 body.append(summary);
 if(pendingReview.length){
  const notice=E('p','Abra os cartões a conferir para comparar a foto com as marcações registradas.');
  notice.className='se7-correction-notice';body.append(notice);
 }
 if(!total)body.append(E('p','Nenhum aluno encontrado nesta turma.'));
 else {
  const list=E('ul');list.className='se7-correction-list';
  for(const student of [...roster.students].sort((a,b)=>String(a.name||'').localeCompare(String(b.name||''),'pt-BR'))){
   const row=E('li');
   const done=corrected.has(student.id),record=byStudent.get(student.id),needsReview=done&&!record.confirmedReadAt;
   const ignored=new Set((record?.annulledQuestions||[]).map(q=>q.index));
   const suspect=(record?.answers||[]).filter((a,i)=>!ignored.has(i)&&a.type!=='single').length;
   const state=E('span',needsReview?(suspect?'Conferir ('+suspect+' marcações)':'Conferir registro anterior'):done?'Conferido':'Pendente');state.className='se7-assessment-badge '+(done&&!needsReview?'is-ready':'is-pending');
   const name=E('span',student.name);name.className='se7-correction-name';
   const actions=E('div');actions.className='se7-correction-actions';actions.append(state);
   if(record){
    const view=button('Ver cartão',()=>openCorrectionCard(e.id,record.id));
    view.setAttribute('aria-label','Ver cartão de '+student.name);actions.append(view);
   }
   row.append(name,actions);
   list.append(row);
  }
  const heading=E('h4','Cartões da turma');heading.className='se7-correction-section-title';
  body.append(heading,list);
 }
 const footer=E('footer');footer.className='se7-correction-footer';
 footer.append(button('Abrir Corretor de Provas',()=>openCorrector(e.id)));
 dialog.replaceChildren(header,body,footer);
}
async function openCorrectionCard(examId,resultId){
 const {result,image,markedAnswers,canReviewSaved}=await SE7.api('exam-result',{id:resultId});
 const dialog=modal('Cartão-resposta corrigido');
 dialog.append(E('p',[result.studentName,result.title].filter(Boolean).join(' · ')));
 if(image){
  const photo=E('img');photo.src=image;photo.alt='Foto salva do cartão-resposta';
  photo.className='se7-exam-preview';
  dialog.append(photo);
 }
 if(window.SE7ExamAnswers)dialog.append(SE7ExamAnswers.render(markedAnswers));
 if(image&&canReviewSaved)dialog.append(button('Revisar pela foto salva',()=>openCorrector(examId,resultId)));
}
function openCorrector(examId='',resultId=''){
 sessionStorage.setItem('se7-corrector-matriz-return',JSON.stringify({
  path:window.location.pathname,examId,resultId,returning:false
 }));
 window.location.assign('/corretor-provas.html?origem=matriz');
}

function restoreCorrectorReturn(){
 const key='se7-corrector-matriz-return';
 const state=JSON.parse(sessionStorage.getItem(key)||'null');
 if(!state?.returning)return;
 sessionStorage.removeItem(key);
 const nav=document.getElementById('nav-se7-exams');
 openTab({currentTarget:nav},'tab-se7-exams');
 void load().then(async()=>{
  const exam=catalog?.exams.find(item=>item.id===state.examId);
  if(exam)await progress(exam);
 }).catch(error=>alert(error.message));
}

window.addEventListener('pageshow',event=>{
 if(event.persisted){
  const key='se7-corrector-matriz-return';
  if(JSON.parse(sessionStorage.getItem(key)||'null')?.returning)sessionStorage.removeItem(key);
 }
});
function heading(title){const h=document.getElementById('se7-page-title'),p=document.getElementById('se7-page-description');if(h)h.textContent=title;if(p)p.textContent=catalog.role==='professor'?'Ambiente do professor • '+(catalog.teacher?.fullname||''):'Gerencie as avaliações da instituição.';const b=document.getElementById('se7-new-enrollment');if(b&&catalog.role==='professor')b.style.display='none';}
function profile(){const t=catalog.teacher,c=catalog.courses.find(c=>c.id===t.courseId);host.replaceChildren(E('h2','Meu cadastro'),E('p','Confira suas informações cadastradas pela instituição. Alterações e inclusão da foto são feitas pelo master.'));const card=E('section');card.className='se7-teacher-profile';const image=E('img');if(/^data:image\/(jpeg|png|webp);base64,/.test(t.profilePhoto||'')){image.src=t.profilePhoto;image.alt='Foto de '+t.fullname;card.append(image);}else {const placeholder=E('div','Foto 3×4 não cadastrada');placeholder.className='se7-teacher-photo-empty';card.append(placeholder);}const info=E('div');info.className='se7-exam-grid';for(const [title,value]of [['Nome completo',t.fullname],['Cargo',t.cargo],['Formação',t.formation],['Conselho',t.council],['Curso ministrado',c?.name],[(t.poloIds||[]).length===1?'Polo vinculado':'Polos vinculados',(catalog.polos||[]).filter(p=>(t.poloIds||[]).includes(p.id)).map(p=>p.name).join(', ')||'Não informado'],['Identificação',t.pin]]){const item=E('div');item.append(E('small',title),E('strong',value||'Não informado'));info.append(item);}card.append(info);host.append(card);}
function teacherNavigation(){let nav=document.getElementById('se7-teacher-nav');if(!nav){nav=E('nav');nav.id='se7-teacher-nav';nav.setAttribute('aria-label','Ambiente do professor');const sidebar=document.getElementById('se7-sidebar');if(sidebar)sidebar.querySelector('.se7-sidebar-brand').after(nav);else host.before(nav);}nav.replaceChildren();const go=async(view,create=false)=>{teacherView=view;await load();if(create)await editor();};for(const [text,icon,view,fn] of [['Criar avaliação','fa-file-pen','create',async()=>{await editor();}],['Minhas avaliações','fa-list-check','exams',()=>go('exams')],['Gestão de apostilas','fa-book','materials',()=>SE7Materials.open()],['Minha frequência','fa-calendar-check','frequency',()=>go('frequency')],['Meus pagamentos','fa-wallet','payments',()=>go('payments')],['Atualizar','fa-arrows-rotate','refresh',load]]){const b=button('',fn);b.className='tab-button se7-teacher-nav-button'+(teacherView===view?' active':'');const i=E('i');i.className='fa-solid '+icon;i.setAttribute('aria-hidden','true');const textNode=E('span',text);textNode.className='se7-nav-label';b.append(i,textNode);nav.append(b);}}
function apply(perfil){appliedRole=perfil;teacherView='profile';if(perfil!=='professor')document.getElementById('se7-teacher-nav')?.remove();document.body.classList.toggle('se7-professor',perfil==='professor');if(!host){host=E('section');host.id='tab-se7-exams';host.className='tab-content';host.style.display='none';const anchor=document.getElementById('tab-settings');if(anchor)anchor.parentElement.append(host);else document.body.append(host);const panel=E('div');panel.className='se7-exam-panel';host.append(panel);host=panel;const nav=document.getElementById('main-tabs-nav');if(nav){const b=button('',async()=>{openTab({currentTarget:b},'tab-se7-exams');await load();});b.className='tab-button';b.id='nav-se7-exams';b.title='Apostilas e Avaliações';b.setAttribute('aria-label','Apostilas e Avaliações');const icon=document.createElementNS('http://www.w3.org/2000/svg','svg');icon.setAttribute('viewBox','-2 0 28 24');icon.setAttribute('width','23');icon.setAttribute('height','20');icon.style.flex='none';icon.setAttribute('fill','none');icon.setAttribute('stroke','currentColor');icon.setAttribute('stroke-width','2');icon.setAttribute('stroke-linecap','round');icon.setAttribute('stroke-linejoin','round');icon.setAttribute('aria-hidden','true');for(const d of ['M12 7v14','M3 18V5a2 2 0 0 1 2-2h3a4 4 0 0 1 4 4 4 4 0 0 1 4-4h3a2 2 0 0 1 2 2v13a1 1 0 0 1-1 1h-4a4 4 0 0 0-4 2 4 4 0 0 0-4-2H4a1 1 0 0 1-1-1z']){const path=document.createElementNS('http://www.w3.org/2000/svg','path');path.setAttribute('d',d);icon.append(path);}const title=E('span','Apostilas e Avaliações');title.className='se7-nav-label';b.append(icon,title);const attendance=nav.querySelector("button[onclick*=\"tab-attendance\"]");const settings=document.getElementById("nav-btn-settings");if(attendance)attendance.after(b);else if(settings)settings.before(b);else nav.append(b);}}window.SE7Materials?.mount(perfil);const nav=document.getElementById('nav-se7-exams');if(nav)nav.style.display=['master','secretaria'].includes(perfil)?'inline-flex':'none';if(['master','secretaria'].includes(perfil))restoreCorrectorReturn();if(perfil==='professor'){document.querySelectorAll('.tab-content').forEach(x=>x.style.display=x.id==='tab-se7-exams'?'block':'none');void load();}else if(!['master','secretaria'].includes(perfil)){document.getElementById('tab-se7-exams').style.display='none';host.replaceChildren();}}
window.SE7Exams={apply,load,bind,editor,simulation};})();
