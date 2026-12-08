(() => {
 const get = id => document.getElementById(id);
 const labels = {entrada:'Entrada', saida_intervalo:'Saída para intervalo', retorno:'Retorno do intervalo', saida:'Saída'};
 const format = new Intl.DateTimeFormat('pt-BR', {dateStyle:'short', timeStyle:'medium', timeZone:'America/Fortaleza'});
 const dialog = get('my-point-dialog');
 if (!dialog) return;
 const button = get('my-point-open');
 const submit = get('my-point-submit');
 const select = get('my-point-kind');
 let requestId, previousKind, historyVersion = 0;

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
   time.textContent = [format.format(new Date(mark.at)), mark.poloName].filter(Boolean).join(' · ');
   row.append(title, time);
   list.append(row);
  }
 }
 async function open(confirmation = '') {
  const status = get('my-point-status');
  const schedule = get('my-point-schedule');
  button.disabled = true;
  status.textContent = 'Carregando marcações…';
  schedule.textContent = '';
  get('my-point-history').replaceChildren();
  try {
   const data = await SE7.api('employee-point-mine', {});
   schedule.textContent = [data.poloName,
    data.periods.length ? data.periods.map(p => p.start + '–' + p.end).join(' e ') : 'Sem horário previsto para hoje'
   ].filter(Boolean).join(' · ');
   render(get('my-point-history'), data.marks);
   button.disabled = !data.ready;
   status.textContent = data.ready ? confirmation : 'O vínculo ainda não está pronto. Confira a data de início, o polo e a jornada com o Master.';
  } catch (error) { status.textContent = error.message; }
 }
 button.onclick = () => {
  select.value = '';
  requestId = crypto.randomUUID();
  previousKind = '';
  get('my-point-confirm-status').textContent = '';
  dialog.showModal();
 };
 get('my-point-cancel').onclick = () => { if (!submit.disabled) dialog.close(); };
 dialog.addEventListener('cancel', event => { if (submit.disabled) event.preventDefault(); });
 get('my-point-form').onsubmit = async event => {
  event.preventDefault();
  if (submit.disabled) return;
  submit.disabled = true;
  select.disabled = true;
  const status = get('my-point-confirm-status');
  status.textContent = 'Registrando…';
  try {
   if (previousKind && previousKind !== select.value) requestId = crypto.randomUUID();
   previousKind = select.value;
   const {mark} = await SE7.api('employee-point-punch', {kind:select.value,requestId});
   dialog.close();
   await open(labels[mark.kind] + ' registrada em ' + format.format(new Date(mark.at)) + '.');
  } catch (error) { status.textContent = error.message; }
  finally { submit.disabled = false; select.disabled = false; }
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
