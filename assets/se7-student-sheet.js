/* Ficha de consulta: usa dados já carregados; frequência do Totem apenas sob demanda. */
(()=>{
 let current=null,sequence=0,scrollLock=null;
 const allowed=()=>['master','secretaria','financeiro'].includes(JSON.parse(sessionStorage.getItem('usuario_logado')||'{}').perfil);
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=String(text??'—');return n;};
 const br=v=>window.SE7Finance?.dateBR?SE7Finance.dateBR(v):/^\d{4}-\d{2}-\d{2}/.test(String(v||''))?String(v).slice(0,10).split('-').reverse().join('/'):v||'—';
 const cpf=v=>{const d=String(v||'').replace(/\D/g,'');return d.length===11?d.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/,'$1.$2.$3-$4'):v||'—';};
 const phone=v=>{let d=String(v||'').replace(/\D/g,'');if(d.length>11&&d.startsWith('55'))d=d.slice(2);return d.length===11?d.replace(/(\d{2})(\d{5})(\d{4})/,'($1) $2-$3'):d.length===10?d.replace(/(\d{2})(\d{4})(\d{4})/,'($1) $2-$3'):v||'—';};
 function fields(list){const grid=el('dl');grid.className='se7-sheet-fields';for(const [name,value]of list){const box=el('div');box.append(el('dt',name),el('dd',value||'—'));grid.append(box);}return grid;}
 function table(head,rows,empty){if(!rows.length)return el('p',empty);const t=el('table'),h=el('thead'),tr=el('tr');for(const c of head)tr.append(el('th',c));h.append(tr);t.append(h);const body=el('tbody');for(const row of rows){const r=el('tr');for(const c of row){const cell=el('td');if(c instanceof Node)cell.append(c);else cell.textContent=String(c??'—');r.append(cell);}body.append(r);}t.append(body);return t;}
 const dialog=el('dialog');dialog.id='se7-student-sheet';dialog.className='se7-student-sheet';dialog.setAttribute('aria-labelledby','se7-sheet-title');
 const header=el('header'),title=el('h2');title.id='se7-sheet-title';const close=el('button','Fechar');close.type='button';close.onclick=()=>dialog.close();header.append(title,close);const subtitle=el('p','Ficha de consulta — somente visualização'),nav=el('nav'),content=el('section');content.setAttribute('aria-live','polite');dialog.append(header,subtitle,nav,content);
 dialog.addEventListener('close',()=>{sequence++;current=null;content.replaceChildren();if(scrollLock){document.documentElement.style.overflow=scrollLock.html;document.body.style.overflow=scrollLock.body;scrollLock=null;}});
 dialog.addEventListener('wheel',event=>{const inside=content.contains(event.target),max=content.scrollHeight-content.clientHeight;if(!inside||max<=0||(event.deltaY<0&&content.scrollTop<=0)||(event.deltaY>0&&content.scrollTop>=max-1))event.preventDefault();},{passive:false});
 const canReset=()=>['master','secretaria'].includes(JSON.parse(sessionStorage.getItem('usuario_logado')||'{}').perfil);
 const accessDialog=el('dialog');accessDialog.className='se7-student-access';accessDialog.setAttribute('aria-labelledby','se7-access-title');
 const accessTitle=el('h2','Gerar senha temporária');accessTitle.id='se7-access-title';
 const accessBody=el('div'),accessActions=el('div');accessActions.className='se7-access-actions';
 const generate=el('button','Gerar senha temporária'),copy=el('button','Copiar dados de acesso'),dismiss=el('button','Fechar');
 for(const b of [generate,copy,dismiss])b.type='button';copy.hidden=true;
 let accessStudent=null,accessText='',accessBusy=false;
 const accessStatus=el('p');accessStatus.setAttribute('role','status');
 accessActions.append(generate,copy,dismiss);accessDialog.append(accessTitle,accessBody,accessStatus,accessActions);
 function clearAccess(){accessStudent=null;accessText='';accessBody.replaceChildren();accessStatus.textContent='';copy.hidden=true;}
 accessDialog.addEventListener('close',clearAccess);accessDialog.addEventListener('cancel',e=>{if(accessBusy)e.preventDefault();});
 dismiss.onclick=()=>accessDialog.close();
 function openAccess(){if(!canReset()||!current)return;const student=students.find(s=>s.id===current.id);if(!student)return;clearAccess();accessStudent={id:student.id,fullname:student.fullname,cpf:student.cpf};
  accessBody.append(el('p',student.fullname),el('p','A nova senha substituirá a senha anterior e encerrará as sessões do aluno. Ela vale por 24 horas; o aluno deverá criar outra senha ao entrar.'));
  generate.hidden=false;generate.disabled=false;dismiss.disabled=false;accessDialog.showModal();
 }
 generate.onclick=async()=>{if(accessBusy||!canReset()||!accessStudent)return;const target=accessStudent;accessBusy=true;generate.disabled=true;dismiss.disabled=true;generate.textContent='Aguarde…';accessStatus.textContent='Gerando os dados de acesso…';
  try{const result=await SE7.api('reset-student',{id:target.id});if(!result.temporary)throw Error('O servidor não retornou a senha temporária.');
   accessText='Olá, '+target.fullname+'!\nSeus dados de acesso ao Portal do Aluno:\nCPF: '+cpf(target.cpf)+'\nSenha temporária: '+result.temporary+'\n\nA senha vale por 24 horas. Ao entrar, crie sua nova senha. Não compartilhe seus dados de acesso.';
   const text=el('textarea');text.readOnly=true;text.value=accessText;text.rows=9;text.setAttribute('aria-label','Dados de acesso para copiar');accessBody.replaceChildren(text);generate.hidden=true;copy.hidden=false;accessStatus.textContent='Senha temporária gerada. Copie e envie somente ao aluno.';
  }catch(e){accessStatus.textContent='Não foi possível gerar a senha: '+e.message;}finally{accessBusy=false;generate.disabled=false;dismiss.disabled=false;generate.textContent='Gerar senha temporária';}
 };
 copy.onclick=async()=>{try{await navigator.clipboard.writeText(accessText);accessStatus.textContent='Dados de acesso copiados.';}catch{const text=accessBody.querySelector('textarea');text?.focus();text?.select();accessStatus.textContent='Selecione o texto e pressione Ctrl+C para copiar.';}};
 const accessButton=el('button','Gerar senha temporária');accessButton.type='button';accessButton.className='se7-sheet-access-button';accessButton.onclick=openAccess;
 const labels={personal:'Dados pessoais',academic:'Dados acadêmicos',finance:'Financeiro',attendance:'Frequência',grades:'Notas',timeline:'Histórico'};
 async function show(tab){if(!current||!allowed()){dialog.close();return;}const state=current,s=students.find(x=>x.id===state.id);if(!s){content.replaceChildren(el('p','Aluno não encontrado.'));return;}for(const b of nav.children)b.setAttribute('aria-pressed',String(b.dataset.tab===tab));const course=courses.find(c=>c.id===s.courseId),group=classes.find(c=>c.id===s.classId);let node;
  if(tab==='personal')node=fields([['Nome completo',s.fullname],['Matrícula',s.code],['CPF',cpf(s.cpf)],['RG',s.rg],['Nascimento',br(s.dob||s.birthDate)],['Sexo',s.sexo||s.gender],['Nacionalidade',s.nacionalidade||s.nationality||'Não informada'],['WhatsApp',phone(s.whatsapp)],['E-mail',s.email],['Endereço',SE7StudentAddress.fields(SE7StudentAddress.resolve(s)).address],['CEP',s.cep],['Situação da matrícula',s.status||'Ativo']]);
  if(tab==='academic'){
   const p=state.academicPlan||window.SE7AcademicPolicy?.planEntry({courseId:s.courseId,classId:s.classId,enrollmentDate:s.enrollmentDate,calendars:academicCalendars})||s.academicEntry||{};
   node=el('div');const grid=fields([['Polo',window.SE7Polos?.name(s.poloId)||s.poloName||'Não informado'],['Curso',course?.name],['Turma',group?.name],['Semestre',s.semestre||s.semester||group?.semestre||group?.semester||course?.semestre],['Matrícula',s.code],['Situação',s.status||'Ativo'],['Data da matrícula',s.enrollmentDate?br(s.enrollmentDate):'Não registrada'],['Início previsto',p.startDate?br(p.startDate):'Aguardando calendário / nova disciplina'],['Disciplina de início',p.startSubject||'Ainda não definida'],['Ingresso da turma',(group?.entrySemester||'').replace('.','/')],['Etapa do curso',group?.stage?group.stage+'º semestre':'Não informada'],['Dias de aula',(group?.weekdays||[]).map(d=>['Domingo','Segunda','Terça','Quarta','Quinta','Sexta','Sábado'][d]).join(', ')],['Horário',group?.startTime&&group?.endTime?group.startTime+' às '+group.endTime:'Não informado']]);node.append(grid);
   if(s.enrollmentDate&&['master','secretaria'].includes(JSON.parse(sessionStorage.getItem('usuario_logado')||'{}').perfil)){const dd=grid.children[6].querySelector('dd'),b=el('button',br(s.enrollmentDate));b.type='button';b.title='Conferir e atualizar o início pelo calendário';b.onclick=async()=>{b.disabled=true;try{const result=await SE7.api('academic-entry-plan',{studentId:s.id});if(current!==state)return;state.academicPlan=result;s.academicEntry=result;void show('academic');}catch(e){b.disabled=false;alert(e.message);}};dd.replaceChildren(b);node.append(el('p','Clique na data da matrícula para atualizar o planejamento após mudanças no calendário.'));}
   node.append(el('h3','Disciplinas anteriores ao ingresso'),table(['Disciplina','Semestre','Período','Observação'],(p.notTaken||[]).map(g=>[g.subject,g.semester||'—',br(g.firstDate)+' a '+br(g.lastDate),g.reason]),s.enrollmentDate?'Nenhuma disciplina anterior encontrada no calendário cadastrado.':'Data histórica não registrada; nenhuma disciplina será presumida como anterior.'));
   node.append(el('h3','Disciplinas previstas a partir do ingresso'),table(['Início do aluno','Disciplina','Semestre','Ingresso'],(p.planned||[]).map(g=>[br(g.entryDate||g.firstDate),g.subject,g.semester||'—',g.missedDates?.length?'A partir da 2ª aula':'A partir da 1ª aula']),'Nenhuma nova disciplina futura encontrada. Confira o calendário da turma.'));
  }
  if(tab==='finance'){try{if(!state.financePromise)state.financePromise=window.SE7Polos?.finance(s.id,true);await state.financePromise;}catch(e){state.financePromise=null;if(current===state)content.replaceChildren(el('p','Não foi possível consultar as mensalidades. Feche e tente novamente.'));return;}if(current!==state||nav.querySelector('[data-tab=finance]')?.getAttribute('aria-pressed')!=='true')return;const invoices=financeLogs.filter(f=>(f.studentId||f.alunoId)===s.id).sort((a,b)=>SE7Finance.compare(a,b));node=table(['Mensalidade','Vencimento','Situação'],invoices.map(f=>[f.description||f.descricao||'Mensalidade',br(f.date||f.vencimento||f.dueDate),/pago|quitad|paid|confirmed|received/i.test(String(f.status))?'Pago':f.status||'Pendente']),'Nenhuma mensalidade registrada.');}
  if(tab==='timeline'){
   content.replaceChildren(el('p','Consultando histórico da matrícula…'));
   const active=()=>current===state&&nav.querySelector('[data-tab=timeline]')?.getAttribute('aria-pressed')==='true';
   let financialWarning=false;
   try{await window.SE7Polos?.finance(s.id);}catch{financialWarning=true;}
   try{
    const {enrollmentTimeline}=await import('/assets/se7-operational-model.js');
    if(!active())return;
    const invoices=financeLogs.filter(f=>(f.studentId||f.alunoId)===s.id);
    const events=enrollmentTimeline(s,invoices,course?.subjects||[]);
    node=el('div');
    if(financialWarning)node.append(el('p','A consulta financeira falhou. São exibidos os pagamentos já carregados.'));
    if(!events.length)node.append(el('p','Nenhum evento registrado.'));
    const list=el('ol');list.className='se7-enrollment-timeline';
    for(const item of events){
     const event=el('li');
     const date=item.at?new Date(item.at).toLocaleDateString('pt-BR',{timeZone:'America/Belem'}):'Data não registrada';
     event.append(el('small',item.kind+' · '+date),el('p',item.label));
     if(item.detail)event.append(el('p',item.detail));
     list.append(event);
    }
    node.append(list);
   }catch{if(active())content.replaceChildren(el('p','Não foi possível carregar o histórico. Tente novamente.'));return;}
  }
  if(tab==='grades'){
   const subjects=course?.subjects||[],rules=window.SE7AttendanceRules;
   const grades=new Map(Object.entries(s.grades||{}));
   const courseSubjects=new Map(subjects.map(sub=>[String(sub.id),sub]));
   for(const sub of subjects){
    if(!grades.has(String(sub.id))&&!grades.has(sub.name))grades.set(String(sub.id),null);
   }
   let authorizations={};
   if(rules){
    content.replaceChildren(el('p','Consultando notas e frequência…'));
    authorizations=await rules.loadGradeAuthorizations(s,subjects,academicCalendars);
    if(current!==state||nav.querySelector('[data-tab=grades]')?.getAttribute('aria-pressed')!=='true')return;
   }
   const rows=[];
   const technical=/t[eé]cnico/i.test(course?.nivel||'')||/\bt[eé]cnic[oa]\b/i.test(course?.name||'');
   for(const [id,g] of grades){
    const sub=courseSubjects.get(id)||subjects.find(subject=>subject.name===id);
    const name=sub?.name||g?.subject||g?.disciplina||'Disciplina '+id;
    const final=rules?rules.gradeFinalValue(g):SE7GradeFormat.numeric(g?.final);
    const exam=SE7GradeFormat.numeric(g?.avaliacao);
    const activity=SE7GradeFormat.numeric(g?.atividade);
    const outcome=sub&&rules?.gradeAttendanceOutcome(s,name,academicCalendars,g,authorizations?.[id],
     technical||g?.examVersionId?final:null,authorizations===null);
    if(final===null&&exam===null&&activity===null&&!outcome)continue;
    const details=el('div');
    if(final!==null)details.append(el('strong',SE7GradeFormat.format(final)));
    else if(exam!==null)details.append(el('strong','Prova: '+SE7GradeFormat.format(g.avaliacao)+' / 5'));
    else if(activity!==null)details.append(el('strong','Atividade: '+SE7GradeFormat.format(g.atividade)+' / 5'));
    if(outcome){
     details.append(el('div',outcome.label));
     if(outcome.frequency)details.append(el('small','Pendência: faltas ('+outcome.frequency.absent+'/'+outcome.frequency.total+' aulas).'));
    }
    rows.push([name,details]);
   }
   rows.sort((a,b)=>a[0].localeCompare(b[0],'pt-BR'));
   node=table(['Disciplina','Nota e situação'],rows,'Nenhuma disciplina com nota ou situação de frequência registrada.');
  }
  if(tab==='attendance'){
   const request=sequence;content.replaceChildren(el('p','Consultando frequência…'));
   try{if(!state.attendancePromise)state.attendancePromise=db.collection('attendance').where('studentId','==',s.id).get().then(snap=>snap.docs.map(d=>d.data())).catch(e=>{state.attendancePromise=null;throw e;});const totem=await state.attendancePromise;if(current!==state||sequence!==request||nav.querySelector('[data-tab="attendance"]')?.getAttribute('aria-pressed')!=='true')return;
    const dates=new Map();for(const record of totem)dates.set(record.data,{status:record.status||'Presente',subject:record.subject||record.disciplina});for(const [date,r]of Object.entries(s.attendance||{}))dates.set(date,typeof r==='string'?{status:r}:r);
    const rows=[...dates].sort((a,b)=>a[0].localeCompare(b[0])).map(([date,r])=>{const event=academicCalendars.find(c=>c.classId===s.classId&&(c.dates||[]).includes(date)&&!['holiday','exam','simulation'].includes(c.eventType));const status=/falta|ausente/i.test(r?.status||'')?'Falta':/presente|present/i.test(r?.status||'')?'Presente':r?.status||'Não informado';const subject=r?.subject||event?.subject||'';const eligible=window.SE7AcademicPolicy?.canAttend(s,date,academicCalendars,subject)??!s.enrollmentDate;const realization=event?.realizations?.[date];return [br(date)+(realization?.actualDate?' • Realização: '+br(realization.actualDate):''),subject||'Disciplina não informada',eligible?(status==='Presente'&&r?.justification?.state==='approved'?'Presente — Falta justificada pela Coordenação':status==='Falta'&&r?.justified?'Falta justificada':status):'Anterior ao ingresso — não contabiliza falta'];});node=table(['Data','Disciplina','Situação'],rows,'Nenhuma frequência registrada.');
   }catch(e){if(current===state)content.replaceChildren(el('p','Não foi possível consultar a frequência. Feche e tente novamente.'));return;}
  }
  if(current===state&&node){content.replaceChildren(node);content.scrollTop=0;window.SE7Motion?.enter(content);}
 }
 function open(id,tab='personal'){if(!allowed())return;const s=students.find(x=>x.id===id);if(!s)return;const finish=window.SE7Operations?.start('sheet');sequence++;current={id};accessButton.hidden=!canReset();title.textContent=s.fullname||'Ficha do aluno';if(!dialog.open){scrollLock={html:document.documentElement.style.overflow,body:document.body.style.overflow};document.documentElement.style.overflow='hidden';document.body.style.overflow='hidden';dialog.showModal();}void show(tab).then(()=>finish?.());}
 for(const [tab,label]of Object.entries(labels)){const b=el('button',label);b.type='button';b.dataset.tab=tab;b.onclick=()=>void show(tab);nav.append(b);}
 nav.append(accessButton);
 document.addEventListener('DOMContentLoaded',()=>{document.body.append(dialog,accessDialog);document.addEventListener('click',event=>{const button=event.target.closest('[data-student-sheet]');if(button&&button.closest('#tab-gestion-students'))open(button.dataset.studentSheet);});});
 window.SE7StudentSheet={open,refreshAcademic(){if(current&&dialog.open&&nav.querySelector('[data-tab=academic]')?.getAttribute('aria-pressed')==='true')void show('academic');}};
})();
