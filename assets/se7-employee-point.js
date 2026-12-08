(() => {
 const get = id => document.getElementById(id);
 const weekdays = ['Segunda-feira', 'Terça-feira', 'Quarta-feira', 'Quinta-feira', 'Sexta-feira', 'Sábado', 'Domingo'];
 const el = (tag, text) => {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  return node;
 };
 const fields = [];
 let data, editing, loadVersion = 0;

 function option(id, label) { return new Option(label, id); }
 function picker(id, placeholder, rows) {
  get(id).replaceChildren(option('', placeholder), ...rows.map(row => option(row.id, row.name)));
 }
 function addDay(name, index) {
  const group = el('fieldset');
  group.className = 'rounded-xl border border-slate-400/40 p-3 space-y-2';
  group.append(el('legend', name));
  const work = el('input');
  work.type = 'checkbox';
  const workLabel = el('label');
  workLabel.append(work, ' Trabalha neste dia');
  group.append(workLabel);
  const periods = el('div');
  periods.className = 'grid grid-cols-2 gap-2';
  const times = ['Entrada 1', 'Saída 1', 'Entrada 2', 'Saída 2'].map(text => {
   const label = el('label', text);
   const input = el('input');
   input.type = 'time';
   input.className = 'block w-full min-w-0 rounded border p-1 dark:bg-slate-900';
   label.append(input);
   periods.append(label);
   return input;
  });
  group.append(periods);
  const update = () => {
   periods.style.display = work.checked ? '' : 'none';
   times.forEach((input, i) => {
    input.disabled = !work.checked;
    input.required = work.checked && (i < 2 || Boolean(times[i === 2 ? 3 : 2].value));
   });
  };
  group.addEventListener('input', update);
  fields[index] = {work, times, update};
  get('employee-point-days').append(group);
 }
 function edit(schedule) {
  editing = schedule;
  picker('employee-point-employee', 'Selecione', data.collaborators.filter(row =>
   schedule ? row.id === schedule.employeeId : !data.schedules.some(item => item.employeeId === row.id)));
  picker('employee-point-polo', 'Selecione', data.locations);
  const employee = get('employee-point-employee');
  employee.disabled = Boolean(schedule);
  employee.value = schedule?.employeeId || '';
  get('employee-point-polo').value = schedule?.poloId || '';
  get('employee-point-from').value = schedule?.effectiveFrom || new Date().toLocaleDateString('en-CA', {timeZone:'America/Fortaleza'});
  fields.forEach(({work, times, update}, i) => {
   const shifts = schedule?.days[i]?.shifts || [];
   work.checked = shifts.length > 0;
   const values = shifts.flatMap(shift => [shift.start, shift.end]);
   times.forEach((input, j) => { input.value = values[j] || ''; });
   update();
  });
  get('employee-point-form-title').textContent = schedule ? 'Editar escala' : 'Vincular colaborador';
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
    const button = el('button', 'Editar escala');
    button.type = 'button';
    button.className = 'se7-point-edit';
    button.onclick = () => edit(schedule);
    header.append(identity, button);
    const date = el('p', 'Início em ' + schedule.effectiveFrom.split('-').reverse().join('/'));
    date.className = 'se7-point-effective';
    const groups = new Map();
    for (const [index, day] of schedule.days.entries()) {
     if (!day.shifts.length) continue;
     const key = JSON.stringify(day.shifts);
     if (!groups.has(key)) groups.set(key, {indexes: [], shifts: day.shifts});
     groups.get(key).indexes.push(index);
    }
    const timetable = el('ul');
    timetable.className = 'se7-point-times';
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
     timetable.append(row);
    }
    card.append(header, date, timetable);
    list.append(card);
   }
  } catch (error) {
   if (version === loadVersion) status.textContent = error.message;
  }
 }
 if (!get('tab-employee-point')) return;
 weekdays.forEach(addDay);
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
   const days = fields.map(({work, times}) => {
    if (!work.checked) return [];
    const [start, end, secondStart, secondEnd] = times.map(input => input.value);
    return [{start, end}, ...(secondStart || secondEnd ? [{start: secondStart, end: secondEnd}] : [])];
   });
   await SE7.api('employee-point-save', {
    employeeId: get('employee-point-employee').value,
    poloId: get('employee-point-polo').value,
    effectiveFrom: get('employee-point-from').value,
    revision: editing?.revision || 0, days
   });
   get('employee-point-form').hidden = true;
   await load();
   status.textContent = 'Escala salva.';
  } catch (error) {
   status.textContent = error.message;
  } finally {
   submit.disabled = false;
  }
 };
})();
