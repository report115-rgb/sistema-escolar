(() => {
 const get = id => document.getElementById(id);
 const labels = {entrada:'Entrada', saida_intervalo:'Saída para intervalo', retorno:'Retorno do intervalo', saida:'Saída'};
 const locationLabels = {inside:'Dentro da área informada', outside:'Fora da área informada', uncertain:'Localização imprecisa', unavailable:'GPS indisponível', unconfigured:'Área do polo sem configuração'};
 const format = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short', timeStyle:'medium', timeZone:'America/Fortaleza'});
 const dateKey = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Fortaleza'});
 const clock = new Intl.DateTimeFormat('pt-BR',{timeStyle:'medium',timeZone:'America/Fortaleza'});
 const dialog = get('my-point-dialog');
 if (!dialog) return;
 const button = get('my-point-open');
 const submit = get('my-point-submit');
 const kindDisplay = get('my-point-kind');
 const gpsButton = get('my-point-gps');
 const confirmStatus = get('my-point-confirm-status');
 let location, expirationTimer, saving = false;
 let requestId, nextKind, historyVersion = 0, viewVersion = 0, previewUid;

 const scheduleLabels = {regular:'Horário oficial', special:'Horário especial', recess:'Recesso'};
 const justificationLabels = {pending:'Aguardando análise',approved:'Justificativa aceita',rejected:'Justificativa recusada'};
 const justificationAction = (operation,payload) => SE7.api('employee-point-justification-'+operation,payload);
 const monthLabel = new Intl.DateTimeFormat('pt-BR',{month:'long',year:'numeric',timeZone:'UTC'});
 const scheduleLabel = marks => [...new Set(marks.map(mark=>scheduleLabels[mark.scheduleKind]||'Não identificado'))].join(' / ');

 function render(list, marks, showSchedule = false) {
  list.replaceChildren();
  if (!marks.length) {
   const empty = document.createElement('li');
   empty.textContent = 'Nenhuma marcação registrada.';
   list.append(empty);
   return;
  }
  for (const [day,dayMarks] of groupMarks(marks)) {
   const entry = document.createElement('li');
   entry.className = 'se7-point-day';
   const date = document.createElement('time');
   date.className = 'se7-point-day-date';
   date.dateTime = day;
   date.textContent = displayDay(day);
   const events = document.createElement('ol');
   events.className = 'se7-point-day-events';
   for (const mark of dayMarks) {
    events.append(renderMark(mark));
   }
   const total = document.createElement('p');
   total.className = 'se7-point-day-total';
   const time = workedTime(dayMarks);
   if (showSchedule) {
    const heading = document.createElement('div');
    heading.className = 'se7-point-history-day-heading';
    const schedule = document.createElement('small');
    schedule.className = 'se7-point-history-day-schedule';
    schedule.textContent = scheduleLabel(dayMarks);
    total.textContent = time === 'Pendente' ? time : 'Total '+time;
    if (time === 'Pendente') total.classList.add('is-pending');
    heading.append(date,total,schedule);
    entry.append(heading,events);
   } else {
    total.textContent = 'Carga horária do dia · ' + time;
    entry.append(date,events,total);
   }
   list.append(entry);
  }
 }
 const weekday = new Intl.DateTimeFormat('pt-BR',{weekday:'long',timeZone:'UTC'});
 const shortWeekday = new Intl.DateTimeFormat('pt-BR',{weekday:'short',timeZone:'UTC'});
 const displayDate = day => day.split('-').reverse().join('/');
 function displayDay(day, compact = false) {
  const date = new Date(day+'T12:00:00Z');
  const numeric = displayDate(day);
  if (!Number.isFinite(date.getTime())) return numeric;
  const label = (compact ? shortWeekday : weekday).format(date);
  return label.charAt(0).toUpperCase() + label.slice(1) + ' · ' + numeric;
 }
 function groupMarks(marks) {
  const days = new Map();
  for (const mark of marks) {
   const day = mark.date || dateKey.format(new Date(mark.at));
   if (!days.has(day)) days.set(day,[]);
   days.get(day).push(mark);
  }
  return [...days.entries()].sort(([a],[b])=>b.localeCompare(a))
   .map(([day,entries])=>[day,entries.sort((a,b)=>Date.parse(a.at)-Date.parse(b.at))]);
 }

 function workedMinutes(marks) {
  let startedAt = null, expected = 'entrada', elapsed = 0;
  for (const {kind,at} of marks) {
   const instant = Date.parse(at);
   if (!Number.isFinite(instant)) return null;
   if (kind === expected && (kind === 'entrada' || kind === 'retorno')) {
    startedAt = instant;
    expected = 'encerrar';
   } else if (expected === 'encerrar' && (kind === 'saida_intervalo' || kind === 'saida') && instant >= startedAt) {
    elapsed += instant - startedAt;
    expected = kind === 'saida' ? 'concluído' : 'retorno';
   } else return null;
  }
  if (expected !== 'concluído') return null;
  return Math.floor(elapsed / 60000);
 }

 function formatWorkedTime(minutes) {
  if (minutes === null) return 'Pendente';
  return Math.floor(minutes / 60)+'h '+String(minutes % 60).padStart(2,'0')+'min';
 }

 const workedTime = marks => formatWorkedTime(workedMinutes(marks));

 function plannedTime(marks) {
  const schedules=new Set(marks.filter(mark=>Array.isArray(mark.scheduledPeriods)).map(({scheduledPeriods})=>
   scheduledPeriods.map(({start,end})=>start+'–'+end).join(' / ') || 'Sem horário previsto'
  ));
  if(schedules.size>1)return 'Horário a conferir';
  return schedules.values().next().value || 'Horário indisponível';
 }

 function personalFields(data,name) {
  const {birthDate,cpf,rg,street,number,complement,neighborhood,city,state,cep}=data.collaborator||{};
  const cpfDigits=String(cpf||'').replace(/\D/g,'');
  const cepDigits=String(cep||'').replace(/\D/g,'');
  const address=[street,number,complement,neighborhood,[city,state].filter(Boolean).join(' / ')].filter(Boolean).join(', ');
  return [
   ['Nome completo',data.name||name],
   ['Data de nascimento',birthDate ? displayDate(birthDate) : 'Não informada'],
   ['CPF',cpfDigits.length===11 ? cpfDigits.replace(/^(\d{3})(\d{3})(\d{3})(\d{2})$/,'$1.$2.$3-$4') : 'Não informado'],
   ['RG',rg],
   ['Endereço',address],
   ['CEP',cepDigits.length===8 ? cepDigits.replace(/^(\d{5})(\d{3})$/,'$1-$2') : cep]
  ].filter(([,value])=>value);
 }

 function writePointPanel(writer,title,fields,followingSpace=0) {
  const {font,bold,blue,gray,ink,light}=writer;
  const columnWidth=523/2;
  const rows=[];
  for(let i=0;i<fields.length;i+=2){
   rows.push(fields.slice(i,i+2).map(([label,value])=>({label,lines:writer.wrap(value,bold,9.5,columnWidth-28)})));
  }
  const rowHeight=row=>Math.max(...row.map(field=>field.lines.length))*12+12;
  const height=29+rows.reduce((total,row)=>total+rowHeight(row),0);
  writer.need(height+9+followingSpace);
  const page=writer.page,top=writer.y;
  page.drawRectangle({x:36,y:top-height,width:523,height,color:light});
  page.drawText(title,{x:49,y:top-17,size:9,font:bold,color:blue});
  let y=top-30;
  for(const row of rows){
   row.forEach(({label,lines},i)=>{
    const x=49+i*columnWidth;
    page.drawText(label,{x,y,size:7.8,font,color:gray});
    lines.forEach((line,j)=>page.drawText(line,{x,y:y-12-j*12,size:9.5,font:bold,color:ink}));
   });
   y-=rowHeight(row);
  }
  writer.y=top-height-9;
 }

 function writeLaborNotes(writer) {
  writer.need(143);
  writer.heading('Notas sobre jornada e faltas');
  writer.line('Jornada normal máxima geral: 44h semanais até 15/12/2026, 42h de 16/12/2026 a 15/12/2027 e 40h a partir de 16/12/2027. Limite diário geral de 8h, observadas as regras de compensação e a norma coletiva aplicável.',{size:8.5});
  writer.line('Divisores de referência para o salário-hora: 220 para 44h, 210 para 42h e 200 para 40h semanais. A previsão de horas no mês depende do calendário e da escala. Aplica-se o divisor mais favorável quando cabível.',{size:8.5});
  writer.line('Faltas injustificadas podem gerar desconto do tempo não trabalhado e, quando cabível, da remuneração do repouso semanal. Ausências legalmente abonadas preservam o salário. Confira as justificativas e as marcações incompletas antes do fechamento da folha.',{size:8.5});
  writer.line('Base legal: CF, art. 7º, XIII e XV; EC 141/2026, arts. 6º e 7º; Decreto 13.173/2026, art. 5º; CLT, arts. 64, 462 e 473; Lei 605/1949, art. 6º; Portaria MTE 2.041/2026, art. 12.',{size:7.5});
 }

 function writeReview(writer,data,days,share) {
  const pending = new Map();
  const datesWithMarks = new Set(days.map(({day})=>day));
  for(const day of data.workload?.scheduledDays || []){
   if(!datesWithMarks.has(day))pending.set(day,'Dia previsto sem marcações');
  }
  for(const {day,marks,minutes} of days){
   if(minutes!==null || day>=data.date)continue;
   const last=marks.at(-1)?.kind;
   const label=last==='saida_intervalo' ? 'Retorno do intervalo sem marcação' :
    ['entrada','retorno'].includes(last) ? 'Saída sem marcação' : 'Sequência de marcações a conferir';
   pending.set(day,label);
  }
  for(const {date,reason,state} of data.justifications || []){
   const status=justificationLabels[state];
   if(state==='approved')pending.delete(date);
   const details=[pending.get(date),status,share ? '' : reason].filter(Boolean);
   pending.set(date,details.join(' · '));
  }
  writer.need(85);
  writer.heading('Pendências e justificativas');
  if(!pending.size){
   writer.line('Nenhuma pendência de conferência.');
   return;
  }
  const rows=[...pending].sort(([a],[b])=>a.localeCompare(b)).map(([date,issue])=>[displayDay(date,true),issue]);
  writer.table(['Data','Conferência'],rows,[95,428]);
 }

 async function downloadHistory(data,name,isCurrent,share=false) {
  const {createWriter}=await import('/assets/se7-document-design.js');
  const cached=globalInstitutionData;
  const institution=cached.name&&cached.cnpj
   ? cached
   : (await db.collection('config').doc('institution').get({source:'server'})).data();
  if(!institution?.name||!institution.cnpj)throw Error('Confira a identificação da empresa no cadastro da instituição.');
  const cnpj=String(institution.cnpj);
  const digits=cnpj.replace(/\D/g,'');
  const writer=await createWriter({
   name:institution.name,
   razao:institution.razao||institution.razaoSocial,
   cnpj:digits.length===14?digits.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/,'$1.$2.$3/$4-$5'):cnpj,
   end:institution.end||institution.address,
   stateRegistration:institution.stateRegistration||institution.inscricaoEstadual,
   municipalRegistration:institution.municipalRegistration||institution.inscricaoMunicipal
  },{completeInstitutionHeader:true,label:'REGISTRO DE PONTO'});
  const competence=monthLabel.format(new Date(data.month+'-01T12:00:00Z'));
  writer.heading('Histórico mensal de ponto');
  const partial=data.date?.startsWith(data.month);
  writer.line('Competência: '+competence+(partial ? ' · Parcial até '+displayDate(data.date) : ''),{strong:true});
  const collaborator=data.collaborator;
  if(share)writer.line('Colaborador: '+(data.name||name),{strong:true});
  else writePointPanel(writer,'Dados pessoais',personalFields(data,name));
  const employment=[
   ['Polo do vínculo',data.poloName],
   ['Cargo',collaborator?.role],
   ['Admissão',collaborator?.admissionDate?displayDate(collaborator.admissionDate):''],
   ['Início do vínculo no ponto',data.effectiveFrom?displayDate(data.effectiveFrom):'']
  ];
  if(!share)writePointPanel(writer,'Dados do vínculo',employment.filter(([,value])=>value));
  writer.line('Marcações por dia',{size:10,strong:true,color:writer.blue});
  const kinds=Object.keys(labels);
  const headings=['Data','Entrada','Saída para intervalo','Retorno do intervalo','Saída','Carga horária','Jornada / Horário previsto'];
  const days=groupMarks(data.marks).reverse().map(([day,marks])=>({day,marks,minutes:workedMinutes(marks)}));
  const values=days.map(({day,marks,minutes})=>[displayDay(day,true),
   ...kinds.map(kind=>marks.filter(mark=>mark.kind===kind).map(mark=>clock.format(new Date(mark.at))).join(' / ')||'—'),formatWorkedTime(minutes),scheduleLabel(marks)+' · '+plannedTime(marks)
  ]);
  if(values.length){
   writer.table(headings,values,[79,54,78,78,54,68,112]);
   writer.line('— = sem marcação registrada.',{size:8});
  }else writer.line('Nenhuma marcação registrada nesta competência.');
  const total=days.reduce((sum,{minutes})=>sum+(minutes??0),0);
  const pending=days.filter(({minutes})=>minutes===null).length;
  const overview=[['Carga horária total trabalhada',formatWorkedTime(total)]];
  if(data.workload){
   const expected=partial ? data.workload.accruedMinutes : data.workload.monthlyMinutes;
   const difference=total-expected;
   const sign=difference<0 ? '−' : difference>0 ? '+' : '';
   overview.push(
    [partial ? 'Horas previstas até '+displayDate(data.date) : 'Horas previstas na competência',formatWorkedTime(expected)],
    [partial || pending ? 'Diferença a conferir (parcial)' : 'Diferença a conferir',sign+formatWorkedTime(Math.abs(difference))],
    ['Escala regular cadastrada',formatWorkedTime(data.workload.weeklyMinutes)+' por semana']
   );
   if(partial)overview.push(['Previsão para o mês inteiro',formatWorkedTime(data.workload.monthlyMinutes)]);
  }
  overview.push(['Dias com marcações',String(days.length)]);
  writePointPanel(writer,'Resumo da competência',overview,(data.workload ? 29 : 0)+(pending ? 18 : 0));
  if(data.workload)writer.line('Previsão pela escala cadastrada, incluindo horários especiais e recessos. Confira a diferença, os feriados, os abonos e as compensações antes de fechar a folha.',{size:8});
  if(pending)writer.line(pending===1?'1 dia com marcações pendentes ficou fora do total.':pending+' dias com marcações pendentes ficaram fora do total.');
  writeReview(writer,data,days,share);
  if(!share)writeLaborNotes(writer);
  const issuedAt=new Intl.DateTimeFormat('pt-BR',{dateStyle:'short',timeStyle:'medium',timeZone:'America/Sao_Paulo'}).format(new Date());
  const file=await writer.finish('Emitido em '+issuedAt+' (horário de Brasília)');
  if (!isCurrent()) return;
  saveFile(file,'historico-ponto-SE7-'+data.month+(share ? '-compartilhamento' : '')+'.pdf');
 }

 function saveFile(file,name) {
  const url=URL.createObjectURL(file);
  const link=document.createElement('a');
  link.href=url;link.download=name;link.click();
  setTimeout(()=>URL.revokeObjectURL(url),30000);
 }

 function renderMark(mark) {
   const row = document.createElement('li');
   const title = document.createElement('strong');
   title.textContent = labels[mark.kind];
   const time = document.createElement('time');
   time.dateTime = mark.at;
   time.textContent = clock.format(new Date(mark.at));
   const event = document.createElement('div');
   event.className = 'se7-point-mark-event';
   event.append(title,time);
   const context = document.createElement('div');
   context.className = 'se7-point-mark-context';
   if (mark.poloName) {
    const polo = document.createElement('small');
    polo.textContent = mark.poloName;
    context.append(polo);
   }
   if (locationLabels[mark.location]) {
    const badge = document.createElement('span');
    badge.className = 'se7-point-badge';
    badge.dataset.location = mark.location;
    badge.textContent = mark.gpsException ? 'GPS impreciso · liberação automática' : locationLabels[mark.location];
    context.append(badge);
   }
   row.append(event,context);
   return row;
 }
 async function open({targetUid, confirmation = ''} = {}) {
  const version = ++viewVersion;
  previewUid = targetUid;
  const status = get('my-point-status');
  const schedule = get('my-point-schedule');
  const mode = get('my-point-mode');
  const next = get('my-point-next');
  const polo = get('my-point-polo');
  get('my-point-preview').hidden = !targetUid;
  get('my-point-justify').hidden = true;
  button.hidden = !!targetUid;
  mode.hidden = true;
  polo.textContent = '';
  next.textContent = '—';
  button.disabled = true;
  status.textContent = 'Carregando marcações…';
  schedule.textContent = '—';
  get('my-point-history').replaceChildren();
  try {
   const data = targetUid ? await SE7.api('employee-point-preview', {targetUid}) : await SE7.api('employee-point-mine', {});
   if (version !== viewVersion) return;
   polo.textContent = data.poloName;
   mode.textContent = {special:'Escala especial',recess:'Recesso'}[data.scheduleKind] || '';
   mode.hidden = !mode.textContent;
   schedule.textContent = data.periods.length
    ? data.periods.map(period=>period.start+'–'+period.end).join(' / ')
    : 'Sem horário previsto';
   render(get('my-point-history'), data.marks);
   nextKind = data.nextKind;
   next.textContent = data.ready ? labels[nextKind] || 'Jornada encerrada' : 'Indisponível';
   button.disabled = !data.ready || !nextKind || !!targetUid;
   get('my-point-justify').hidden = !!targetUid;
   get('my-point-justify-date').min = data.effectiveFrom;
   get('my-point-justify-date').max = data.date;
   status.textContent = data.ready ? confirmation : 'O vínculo ainda não está pronto. Confira a data de início, o polo e a jornada.';
  } catch (error) { if (version === viewVersion) status.textContent = error.message; }
 }
 function clearLocation() {
  clearTimeout(expirationTimer);
  location = null;
  submit.disabled = true;
 }
 button.onclick = () => {
  kindDisplay.textContent = labels[nextKind] || 'Jornada encerrada';
  requestId = crypto.randomUUID();
  clearLocation();
  gpsButton.disabled = !!previewUid;
  confirmStatus.textContent = 'Ative o GPS e permita a localização precisa para registrar o ponto.';
  dialog.showModal();
 };
 gpsButton.onclick = async () => {
  clearLocation();
  const currentRequest = requestId;
  gpsButton.disabled = true;
  confirmStatus.textContent = 'Consultando a localização do celular…';
  try {
   let reading;
   if (/\bSE7MeuPonto\/1\b/.test(navigator.userAgent)) {
    reading = JSON.parse(window.prompt('SE7_POINT_GPS_V1') || 'null');
   } else if (navigator.geolocation) {
    reading = await new Promise((resolve,reject) => navigator.geolocation.getCurrentPosition(
     ({coords,timestamp}) => resolve({latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy,capturedAt:timestamp}),
     reject,{enableHighAccuracy:true,maximumAge:0,timeout:12000}
    ));
   }
   if (currentRequest !== requestId || !dialog.open) return;
   const age = Date.now() - reading?.capturedAt;
   if (!Number.isFinite(reading?.latitude) || !Number.isFinite(reading?.longitude) ||
       !Number.isFinite(reading?.accuracy) || reading.accuracy < 1 || reading.accuracy > 100 ||
       !Number.isFinite(age) || age < -5000 || age >= 20000)
    throw Error('Localização indisponível ou imprecisa.');
   let validation;
   try {
    validation = await SE7.api('employee-point-location-check', {location:reading,requestId:currentRequest});
   } catch (error) {
    if (currentRequest === requestId && dialog.open) confirmStatus.textContent = error.message;
    return;
   }
   if (currentRequest !== requestId || !dialog.open) return;
   if (validation.status === 'uncertain') {
    confirmStatus.textContent = 'GPS ativo, mas a posição ainda é imprecisa para validar o polo. Precisão do celular: ' +
     Math.ceil(reading.accuracy) + ' m. Raio do polo: ' + validation.radius +
     ' m. ' + (validation.eligible ? 'Toque em Ativar GPS novamente para confirmar sua posição no polo.' : 'Aproxime-se do ponto de referência do polo e tente novamente.');
    return;
   }
   if (validation.status !== 'inside') {
    confirmStatus.textContent = validation.message;
    return;
   }
   const remaining = 20000 - (Date.now() - reading.capturedAt);
   if (remaining <= 0) {
    confirmStatus.textContent = 'A localização expirou. Toque em Ativar GPS para obter uma nova posição.';
    return;
   }
   location = reading;
   submit.disabled = false;
   confirmStatus.textContent = validation.released ? 'Marcação liberada após a segunda leitura dentro do raio. Confirme para registrar.' : 'Localização validada no polo. Confirme a marcação.';
   expirationTimer = setTimeout(()=>{
    clearLocation();
    confirmStatus.textContent = 'A localização expirou. Toque em Ativar GPS para obter uma nova posição.';
   },remaining);
  } catch {
   if (currentRequest === requestId && dialog.open) {
    confirmStatus.textContent = 'O ponto continua bloqueado. Ative o GPS nas configurações do celular, permita a localização precisa para este site ou app e tente novamente.';
   }
  } finally {
   if (currentRequest === requestId && dialog.open) gpsButton.disabled = false;
  }
 };
 get('my-point-cancel').onclick = () => { if (!saving) dialog.close(); };
 dialog.addEventListener('cancel',event=>{if(saving)event.preventDefault();});
 dialog.addEventListener('close',clearLocation);
 get('my-point-form').onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled || previewUid || saving || !location) return;
  if (Date.now()-location.capturedAt >= 20000) {
   clearLocation();
   confirmStatus.textContent = 'A localização expirou. Toque em Ativar GPS para obter uma nova posição.';
   return;
  }
  const reading=location;
  clearLocation();
  saving=true;
  gpsButton.disabled=true;
  confirmStatus.textContent = 'Validando a área do polo e registrando…';
  try {
   const {mark} = await SE7.api('employee-point-punch', {kind:nextKind,requestId,location:reading});
   dialog.close();
   await open({confirmation:labels[mark.kind] + ' registrada em ' + format.format(new Date(mark.at)) + '.'});
  } catch (error) { confirmStatus.textContent = error.message; }
  finally { saving=false;gpsButton.disabled=false; }
 };
 const justificationDialog = get('my-point-justify-dialog');
 const absenceDate = get('my-point-justify-date');
 const reasonField = get('my-point-justify-reason');
 const fileField = get('my-point-justify-file');
 const sendJustification = get('my-point-justify-send');
 const justificationStatus = get('my-point-justify-status');
 let justificationVersion = 0;
 let justificationDraft;
 let sendingJustification = false;

 const readPdf = file => new Promise((resolve,reject)=>{
  const reader = new FileReader();
  reader.onload = () => resolve(String(reader.result).split(',')[1]);
  reader.onerror = () => reject(Error('Não foi possível ler o PDF. Selecione o arquivo novamente.'));
  reader.readAsDataURL(file);
 });

 function renderJustifications(list,items,actions) {
  list.replaceChildren();
  if(!items.length){
   const empty = document.createElement('li');
   empty.textContent = 'Nenhuma justificativa neste mês.';
   list.append(empty);
  }
  for(const item of items){
   const row = document.createElement('li');
   row.className = 'se7-point-day';
   const title = document.createElement('strong');
   title.textContent = displayDay(item.date)+' · '+justificationLabels[item.state];
   const reason = document.createElement('p');
   reason.textContent = item.reason;
   reason.className = 'break-words';
   row.append(title,reason);
   if(actions)row.append(actions(item));
   list.append(row);
  }
 }

 async function refreshOwnJustifications() {
  const version = ++justificationVersion;
  const list = get('my-point-justify-list');
  list.replaceChildren();
  if(!absenceDate.validity.valid)return;
  try{
   const {justifications} = await justificationAction('list',{month:absenceDate.value.slice(0,7)});
   if(version===justificationVersion && justificationDialog.open)renderJustifications(list,justifications);
  }catch(error){
   if(version===justificationVersion && justificationDialog.open)justificationStatus.textContent = error.message;
  }
 }

 get('my-point-justify').onclick = () => {
  if(previewUid)return;
  absenceDate.value = absenceDate.max;
  reasonField.value = fileField.value = '';
  justificationDraft = null;
  justificationStatus.textContent = '';
  justificationDialog.showModal();
  void refreshOwnJustifications();
 };
 absenceDate.onchange = () => void refreshOwnJustifications();
 justificationDialog.addEventListener('cancel',event=>{if(sendingJustification)event.preventDefault();});
 get('my-point-justify-form').onsubmit = async event => {
  event.preventDefault();
  if(sendingJustification || previewUid || sendJustification.disabled)return;
  const file = fileField.files[0];
  const date = absenceDate.value;
  const reason = reasonField.value.trim();
  if(!reason || !file || file.size>2*1024*1024){
   justificationStatus.textContent = 'Preencha o motivo e escolha um PDF de até 2 MB.';
   return;
  }
  if(!justificationDraft || justificationDraft.file!==file || justificationDraft.date!==date || justificationDraft.reason!==reason)
   justificationDraft = {file,date,reason,requestId:crypto.randomUUID()};
  const fields = [absenceDate,reasonField,fileField,sendJustification,get('my-point-justify-close')];
  sendingJustification = true;
  fields.forEach(field=>{field.disabled=true;});
  justificationStatus.textContent = 'Enviando justificativa…';
  try{
   await justificationAction('save',{date,reason,requestId:justificationDraft.requestId,file:{base64:await readPdf(file)}});
   reasonField.value = fileField.value = '';
   justificationDraft = null;
   justificationStatus.textContent = 'Justificativa enviada para análise.';
   await refreshOwnJustifications();
  }catch(error){
   justificationStatus.textContent = error.message;
  }finally{
   sendingJustification = false;
   fields.forEach(field=>{field.disabled=false;});
  }
 };

 const manager = get('employee-point-history-dialog');
 const historyMonth = get('employee-point-history-month');
 get('employee-point-history-close').onclick = () => manager.close();
 manager.addEventListener('close', () => { historyVersion++; });
 function history(employeeId, name) {
  historyMonth.max = dateKey.format(new Date()).slice(0,7);
  historyMonth.value = historyMonth.max;
  get('employee-point-history-name').textContent = name;
  historyMonth.onchange = () => void loadHistory(employeeId,name);
  if (!manager.open) manager.showModal();
  void loadHistory(employeeId,name);
 }
 async function loadHistory(employeeId,name) {
  const version = ++historyVersion;
  const month = historyMonth.value;
  const status = get('employee-point-history-status');
  const list = get('employee-point-history-list');
  const pdf = get('employee-point-history-pdf');
  const share = get('employee-point-history-share');
  const justificationSection = get('employee-point-justifications');
  const isCurrent = () => version === historyVersion && manager.open;
  pdf.disabled = share.disabled = true;
  pdf.onclick = share.onclick = null;
  justificationSection.hidden = true;
  historyMonth.disabled = false;
  list.closest('.se7-point-history-body').scrollTop = 0;
  list.replaceChildren();
  if (!historyMonth.checkValidity()) {
   status.textContent = 'Selecione uma competência válida.';
   return;
  }
  status.textContent = 'Carregando marcações…';
  try {
   const data = await SE7.api('employee-point-history',{employeeId,month});
   if (!isCurrent()) return;
   if (data.marks.length) render(list,data.marks,true);
   const normalStatus = data.marks.length ? '' : 'Nenhuma marcação registrada nesta competência.';
   status.textContent = normalStatus;
   pdf.disabled = share.disabled = false;
   const download = async forSharing => {
    pdf.disabled = share.disabled = historyMonth.disabled = true;
    status.textContent = 'Gerando PDF…';
    try {
     await downloadHistory(data,name,isCurrent,forSharing);
     if (isCurrent()) status.textContent = normalStatus;
    } catch (error) {
     if (isCurrent()) status.textContent = error.message;
    } finally {
     if (isCurrent()) pdf.disabled = share.disabled = historyMonth.disabled = false;
    }
   };
   pdf.onclick = () => void download(false);
   share.onclick = () => void download(true);
   justificationSection.hidden = false;
   renderJustifications(get('employee-point-justification-list'),data.justifications||[],item=>{
    const group = document.createElement('div');
    group.className = 'flex flex-wrap gap-2';
    const addAction = (label,onClick) => {
     const control = document.createElement('button');
     control.type = 'button';
     control.className = 'se7-polo-button';
     control.textContent = label;
     control.onclick = async () => {
      if(!isCurrent())return;
      for(const action of group.children)action.disabled = true;
      try{await onClick();}
      catch(error){if(isCurrent())status.textContent = error.message;}
      finally{for(const action of group.children)action.disabled = false;}
     };
     group.append(control);
    };
    const payload = {employeeId,date:item.date,requestId:item.requestId};
    addAction('Baixar comprovante',async()=>{
     const {base64} = await justificationAction('file',payload);
     if(isCurrent()){
      const bytes = Uint8Array.from(atob(base64),character=>character.charCodeAt(0));
      saveFile(new Blob([bytes],{type:'application/pdf'}),'comprovante-ponto-'+item.date+'.pdf');
     }
    });
    if(item.state==='pending'){
     const decide = async decision => {
      pdf.disabled = share.disabled = true;
      try{
       await justificationAction('decide',{...payload,decision});
       if(isCurrent())await loadHistory(employeeId,name);
      }finally{
       if(isCurrent())pdf.disabled = share.disabled = false;
      }
     };
     addAction('Aceitar',()=>decide('approved'));
     addAction('Recusar',()=>decide('rejected'));
    }
    return group;
   });
  } catch (error) {
   if (isCurrent()) status.textContent = error.message;
  }
 }
 window.SE7MyPoint = {open, history};
})();
