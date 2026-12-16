(() => {
 const get = id => document.getElementById(id);
 const labels = {entrada:'Entrada', saida_intervalo:'Saída para intervalo', retorno:'Retorno do intervalo', saida:'Saída'};
 const locationLabels = {inside:'Dentro da área informada', outside:'Fora da área informada', uncertain:'Localização imprecisa', unavailable:'GPS indisponível', unconfigured:'Área do polo sem configuração'};
 const format = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short', timeStyle:'medium', timeZone:'America/Fortaleza'});
 const dialog = get('my-point-dialog');
 if (!dialog) return;
 const button = get('my-point-open');
 const submit = get('my-point-submit');
 const kindDisplay = get('my-point-kind');
 const gpsButton = get('my-point-gps');
 const confirmStatus = get('my-point-confirm-status');
 let location, expirationTimer, saving = false;
 let requestId, nextKind, historyVersion = 0, viewVersion = 0, previewUid;

 function render(list, marks) {
  list.replaceChildren();
  if (!marks.length) {
   const empty = document.createElement('li');
   empty.textContent = 'Nenhuma marcação registrada.';
   list.append(empty);
   return;
  }
  for (const mark of marks) {
   const row = document.createElement('li');
   const title = document.createElement('strong');
   title.textContent = labels[mark.kind];
   const time = document.createElement('time');
   time.dateTime = mark.at;
   time.textContent = format.format(new Date(mark.at));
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
    badge.textContent = locationLabels[mark.location];
    context.append(badge);
   }
   row.append(event,context);
   list.append(row);
  }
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
       !Number.isFinite(reading?.accuracy) || reading.accuracy <= 0 || reading.accuracy > 100 ||
       !Number.isFinite(age) || age < -5000 || age >= 20000)
    throw Error('Localização indisponível ou imprecisa.');
   location = reading;
   submit.disabled = false;
   confirmStatus.textContent = 'Localização recebida. Confirme a marcação.';
   expirationTimer = setTimeout(()=>{
    clearLocation();
    confirmStatus.textContent = 'A localização expirou. Toque em Ativar GPS para obter uma nova posição.';
   },20000-age);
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
 const manager = get('employee-point-history-dialog');
 get('employee-point-history-close').onclick = () => manager.close();
 async function history(employeeId, name) {
  const version = ++historyVersion;
  const status = get('employee-point-history-status');
  const list = get('employee-point-history-list');
  get('employee-point-history-title').textContent = 'Marcações de ' + name;
  status.textContent = 'Carregando marcações…';
  list.replaceChildren();
  manager.showModal();
  try {
   const data = await SE7.api('employee-point-history', {employeeId});
   if (version !== historyVersion) return;
   render(list, data.marks);
   status.textContent = '';
  } catch (error) { if (version === historyVersion) status.textContent = error.message; }
 }
 window.SE7MyPoint = {open, history};
})();
