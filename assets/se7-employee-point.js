(() => {
 const get = id => document.getElementById(id);
 const weekdays = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
 const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
 };
 const missingHours = 'Horário não registrado. Vá à aba Colaboradores e preencha Admissão e jornada semanal.';
 let data, editing, loadVersion = 0;

 function picker(id, placeholder, rows) {
  get(id).replaceChildren(new Option(placeholder, ''), ...rows.map(row => new Option(row.name, row.id)));
 }
 function timetable(schedule) {
  const list = el('ul');
  list.className = 'se7-point-times';
  const groups = new Map();
  for (const day of schedule) {
   const key = JSON.stringify(day.periods);
   if (!groups.has(key)) groups.set(key, {indexes: [], shifts: day.periods});
   groups.get(key).indexes.push((day.day + 6) % 7);
  }
  const shortDays = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
  for (const {indexes, shifts} of groups.values()) {
   const row = el('li');
   const consecutive = indexes.length > 2 && indexes.every((day, i) => day === indexes[0] + i);
   const label = consecutive
    ? weekdays[indexes[0]].replace('-feira', '') + ' a ' + weekdays[indexes.at(-1)].replace('-feira', '').toLowerCase()
    : indexes.map(index => shortDays[index]).join(', ');
   const hours = el('div');
   hours.append(...shifts.map(shift => el('span', shift.start + '–' + shift.end)));
   row.append(el('strong', label), hours);
   list.append(row);
  }
  return list;
 }
 function availablePolos(employee) {
  return data.locations.filter(location => employee?.poloIds.includes(location.id));
 }
 function refreshLink() {
  const employee = data.collaborators.find(row => row.id === get('employee-point-employee').value);
  const locations = availablePolos(employee);
  picker('employee-point-polo', 'Selecione', locations);
  get('employee-point-polo').value = locations.some(p => p.id === editing?.poloId)
   ? editing.poloId : locations.length === 1 ? locations[0].id : '';
  const preview = get('employee-point-days');
  preview.replaceChildren();
  if (employee) {
   if (!employee.weeklySchedule.length) preview.append(el('p', missingHours));
   else preview.append(timetable(employee.weeklySchedule));
   if (!locations.length) preview.append(el('p', 'Polo indisponível. Confira os polos na ficha em Colaboradores.'));
  }
  get('employee-point-save').disabled = !employee?.weeklySchedule.length || !locations.length;
 }
 function edit(schedule) {
  editing = schedule;
  picker('employee-point-employee', 'Selecione', data.collaborators.filter(row =>
   schedule ? row.id === schedule.employeeId : !data.schedules.some(item => item.employeeId === row.id)));
  const employee = get('employee-point-employee');
  employee.disabled = Boolean(schedule);
  employee.value = schedule?.employeeId || '';
  get('employee-point-from').value = schedule?.effectiveFrom || new Date().toLocaleDateString('en-CA', {timeZone:'America/Fortaleza'});
  refreshLink();
  get('employee-point-form-title').textContent = schedule ? 'Editar vínculo' : 'Vincular colaborador';
  get('employee-point-message').textContent = '';
  get('employee-point-form').hidden = false;
  get('employee-point-form-title').focus();
 }
 async function load(message = 'Consultando colaboradores…') {
  const version = ++loadVersion;
  const status = get('employee-point-message');
  const create = get('employee-point-new');
  const list = get('employee-point-list');
  status.textContent = message;
  list.replaceChildren();
  create.disabled = true;
  try {
   const result = await SE7.api('employee-point-list', {});
   if (version !== loadVersion) return;
   data = result;
   picker('employee-point-location-polo', 'Selecione', data.locations);
   void loadLocation();
   create.disabled = !data.locations.length || !data.collaborators.some(row => !data.schedules.some(item => item.employeeId === row.id));
   status.textContent = data.schedules.length ? '' : 'Nenhum colaborador vinculado.';
   if (!data.locations.length) status.textContent = 'Cadastre um polo ativo para configurar uma escala.';
   for (const schedule of data.schedules) {
    const employee = data.collaborators.find(row => row.id === schedule.employeeId);
    const location = data.locations.find(row => row.id === schedule.poloId);
    const card = el('li');
    card.className = 'se7-point-card';
    const header = el('header');
    const identity = el('div');
    identity.append(el('h4', employee.name), el('p', [employee.role, location?.name || 'Polo indisponível'].filter(Boolean).join(' · ')));
    const button = el('button', 'Editar vínculo');
    button.type = 'button';
    button.className = 'se7-point-edit';
    button.onclick = () => edit(schedule);
    const history = el('button', 'Ver marcações');
    history.type = 'button';
    history.className = 'se7-point-edit';
    history.onclick = () => window.SE7MyPoint.history(employee.id, employee.name);
    const actions = el('div');
    actions.className = 'flex flex-wrap gap-2';
    actions.append(button, history);
    header.append(identity, actions);
    const date = el('p', 'Vínculo desde ' + schedule.effectiveFrom.split('-').reverse().join('/'));
    date.className = 'se7-point-effective';
    card.append(header, date);
    if (employee.weeklySchedule.length) card.append(timetable(employee.weeklySchedule));
    else card.append(el('p', missingHours));
    if (!location || !employee.poloIds.includes(schedule.poloId)) {
     card.append(el('p', 'O polo do vínculo diverge da ficha. Confira o cadastro em Colaboradores e atualize o vínculo.'));
    }
    list.append(card);
   }
  } catch (error) {
   if (version === loadVersion) status.textContent = error.message;
  }
 }
 let locationVersion = 0;
 const locationFields = ['latitude', 'longitude', 'radius'];
 async function loadLocation() {
  const version = ++locationVersion;
  const poloId = get('employee-point-location-polo').value;
  const status = get('employee-point-location-status');
  const save = get('employee-point-location-save');
  save.disabled = true;
  status.textContent = '';
  locationFields.forEach(key => { get('employee-point-' + key).value = ''; });
  if (!poloId) return;
  try {
   const {area} = await SE7.api('employee-point-location-get', {poloId});
   if (version !== locationVersion) return;
   locationFields.forEach(key => { get('employee-point-' + key).value = area?.[key] ?? ''; });
   save.disabled = false;
  } catch (error) { if (version === locationVersion) status.textContent = error.message; }
 }
 get('employee-point-location-polo').onchange = loadLocation;
 get('employee-point-location-form').onsubmit = async event => {
  event.preventDefault();
  const save = get('employee-point-location-save');
  if (save.disabled) return;
  const version = locationVersion;
  const status = get('employee-point-location-status');
  save.disabled = true;
  try {
   const fields = Object.fromEntries(locationFields.map(key => [key, get('employee-point-' + key).valueAsNumber]));
   await SE7.api('employee-point-location-save', {poloId:get('employee-point-location-polo').value, ...fields});
   if (version === locationVersion) status.textContent = 'Localização salva.';
  } catch (error) { if (version === locationVersion) status.textContent = error.message; }
  finally { if (version === locationVersion) save.disabled = false; }
 };
 if (!get('tab-employee-point')) return;
 get('employee-point-employee').onchange = refreshLink;
 window.SE7EmployeePoint = {open() {
  get('employee-point-form').hidden = true;
  void load();
 }};
 get('employee-point-new').onclick = () => edit(null);
 get('employee-point-cancel').onclick = () => { get('employee-point-form').hidden = true; };
 get('employee-point-form').onsubmit = async event => {
  event.preventDefault();
  const submit = get('employee-point-save');
  const status = get('employee-point-message');
  if (submit.disabled) return;
  submit.disabled = true;
  status.textContent = 'Salvando escala…';
  try {
   await SE7.api('employee-point-save', {
    employeeId: get('employee-point-employee').value,
    poloId: get('employee-point-polo').value,
    effectiveFrom: get('employee-point-from').value,
    revision: editing?.revision || 0
   });
   get('employee-point-form').hidden = true;
   await load();
   status.textContent = 'Vínculo salvo.';
  } catch (error) {
   status.textContent = error.message;
  } finally {
   submit.disabled = false;
  }
 };
})();
