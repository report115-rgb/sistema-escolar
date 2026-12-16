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
 button.onclick = () => {
  kindDisplay.textContent = labels[nextKind] || 'Jornada encerrada';
  requestId = crypto.randomUUID();
  submit.disabled = Boolean(previewUid) || !nextKind;
  get('my-point-confirm-status').textContent = previewUid ? 'Prévia do Master. Entre com o login do colaborador para registrar uma marcação.' : '';
  dialog.showModal();
 };
 get('my-point-cancel').onclick = () => {
  if (submit.disabled && !previewUid) return;
  dialog.close();
  if (!previewUid) void open();
 };
 dialog.addEventListener('cancel',event=>{
  if (submit.disabled && !previewUid) event.preventDefault();
  else if (!previewUid) void open();
 });
 get('my-point-form').onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled || previewUid) return;
  submit.disabled = true;
  const status = get('my-point-confirm-status');
  status.textContent = 'Registrando…';
  try {
   let location;
   if (/\bSE7MeuPonto\/1\b/.test(navigator.userAgent)) {
    try { location = JSON.parse(window.prompt('SE7_POINT_GPS_V1') || 'null'); }
    catch { location = null; }
   } else if (navigator.geolocation) {
    location = await new Promise(resolve => navigator.geolocation.getCurrentPosition(
     ({coords,timestamp}) => resolve({latitude:coords.latitude,longitude:coords.longitude,accuracy:coords.accuracy,capturedAt:timestamp}),
     () => resolve(null),{enableHighAccuracy:true,maximumAge:0,timeout:12000}
    ));
   }
   const {mark} = await SE7.api('employee-point-punch', {kind:nextKind,requestId,location});
   dialog.close();
   await open({confirmation:labels[mark.kind] + ' registrada em ' + format.format(new Date(mark.at)) + '.'});
  } catch (error) { status.textContent = error.message; }
  finally { submit.disabled = false; }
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
