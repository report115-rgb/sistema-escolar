(() => {
 const get = id => document.getElementById(id);
 if (!get('tab-employee-point')) return;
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
  const locationStatus = get('employee-point-location-list-status');
  locationStatus.textContent = 'Consultando polos…';
  get('employee-point-location-list').replaceChildren();
  get('employee-point-location-new').disabled = true;
  list.replaceChildren();
  create.disabled = true;
  try {
   const result = await SE7.api('employee-point-list', {});
   if (version !== loadVersion) return;
   data = result;
   picker('employee-point-location-polo', 'Selecione', data.locations);
   get('employee-point-location-new').disabled = !data.locations.length;
   renderLocations();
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
    actions.className = 'se7-point-card-actions';
    const specialButton=el('button','Escalas especiais e recessos');
    specialButton.type='button';specialButton.className='se7-point-edit';
    specialButton.onclick=()=>openSpecial(schedule,employee.name);
    actions.append(button, history,specialButton);
    header.append(identity);
    const date = el('p', 'Vínculo desde ' + schedule.effectiveFrom.split('-').reverse().join('/'));
    date.className = 'se7-point-effective';
    card.append(header, date);
    if (employee.weeklySchedule.length) card.append(timetable(employee.weeklySchedule));
    else card.append(el('p', missingHours));
    if (!location || !employee.poloIds.includes(schedule.poloId)) {
     card.append(el('p', 'O polo do vínculo diverge da ficha. Confira o cadastro em Colaboradores e atualize o vínculo.'));
    }
    card.append(actions);
    list.append(card);
   }
  } catch (error) {
   if (version === loadVersion) {
    status.textContent = error.message;
    locationStatus.textContent = error.message;
   }
  }
 }
 const special = key => get('employee-point-special-'+key);
 const formatDate = date => date.split('-').reverse().join('/');
 let specialLink, specialId;
 function editSpecial(period) {
  specialId=period?.id;
  special('form').reset();
  special('kind').value=period?.kind || 'special';
  special('from').value=period?.from || '';
  special('to').value=period?.to || '';
  special('start').value=period?.periods[0]?.start || '';
  special('end').value=period?.periods[0]?.end || '';
  special('new').hidden=!period;
  special('save').textContent=period?'Salvar alterações':'Salvar período';
  special('status').textContent='';
  special('kind').onchange();
 }
 function openSpecial(link, name) {
  specialLink=link;
  special('name').textContent=name;
  special('list').replaceChildren();
  for(const period of link.exceptions || []){
   const row=el('li');
   const label=period.kind==='recess'?'Recesso':'Horário especial · '+period.periods.map(time=>time.start+'–'+time.end).join(' e ');
   const button=el('button','Editar');
   button.type='button';button.className='se7-point-edit';
   button.onclick=()=>editSpecial(period);
   row.append(el('strong',label),el('span',formatDate(period.from)+' a '+formatDate(period.to)),button);
   special('list').append(row);
  }
  editSpecial(null);
  if(!special('dialog').open)special('dialog').showModal();
 }
 special('kind').onchange=()=>{
  const recess=special('kind').value==='recess';
  special('hours').classList.toggle('hidden',recess);
  special('hours').classList.toggle('grid',!recess);
  special('start').disabled=special('end').disabled=recess;
 };
 special('new').onclick=()=>editSpecial(null);
 special('form').onsubmit=async event=>{
  event.preventDefault();
  const save=special('save');
  if(save.disabled)return;
  save.disabled=true;
  try{
   const {employeeId,revision}=specialLink;
   const exception=Object.fromEntries(['kind','from','to','start','end'].map(key=>[key,special(key).value]));
   await SE7.api('employee-point-special-save',{employeeId,revision,exception:{...exception,id:specialId}});
   await load();
   const current=data.schedules.find(link=>link.employeeId===employeeId);
   if(current&&special('dialog').open)openSpecial(current,special('name').textContent);
   special('status').textContent='Período salvo.';
  }catch(error){special('status').textContent=error.message;}
  finally{save.disabled=false;}
 };
 let locationVersion = 0;
 const locationFields = ['latitude', 'longitude', 'radius'];
 const mapToggle = get('employee-point-map-open');
 const mapPanel = get('employee-point-map-panel');
 const mapStatus = get('employee-point-map-status');
 const areaButton = get('employee-point-map-area');
 const useGps = get('employee-point-map-use-gps');
 const tileStatus = get('employee-point-map-tiles');
 const field = key => get('employee-point-' + key);
 let map, marker, circle, gpsMarker, gpsAccuracy, gpsRequest = 0;

 function poloCenter() {
  const coordinates = ['latitude', 'longitude'].map(key => field(key).valueAsNumber);
  return field('latitude').validity.valid && field('longitude').validity.valid ? coordinates : null;
 }
 function drawArea() {
  if (!map || mapPanel.hidden) return;
  const center = poloCenter();
  areaButton.disabled = !center;
  if (!center) {
   if (marker) map.removeLayer(marker);
   if (circle) map.removeLayer(circle);
   return;
  }
  marker.setLatLng(center).addTo(map);
  if (field('radius').validity.valid) {
   circle.setLatLng(center).setRadius(field('radius').valueAsNumber).addTo(map);
  } else {
   map.removeLayer(circle);
  }
 }
 function placePolo(point) {
  const {lat, lng} = point.wrap();
  field('latitude').value = lat.toFixed(6);
  field('longitude').value = lng.toFixed(6);
  drawArea();
 }
 function closeMap() {
  gpsRequest++;
  mapPanel.hidden = true;
  mapToggle.textContent = 'Abrir mapa';
  mapToggle.setAttribute('aria-expanded', 'false');
  mapStatus.textContent = '';
  useGps.disabled = true;
  gpsMarker?.remove();
  gpsAccuracy?.remove();
 }
 function locate(explicitlyRequested = false) {
  const request = ++gpsRequest;
  function showPosition({latitude, longitude, accuracy}) {
   if (request !== gpsRequest || mapPanel.hidden) return;
   const point = [latitude, longitude];
   gpsMarker.setLatLng(point).addTo(map);
   gpsAccuracy.remove();
   const hasAccuracy = Number.isFinite(accuracy) && accuracy > 0;
   if (hasAccuracy) gpsAccuracy.setLatLng(point).setRadius(accuracy).addTo(map);
   if (!poloCenter() || explicitlyRequested) map.setView(point, hasAccuracy && accuracy > 250 ? 14 : 15);
   const precision = hasAccuracy ? ' Precisão estimada de '+Math.ceil(accuracy)+' m.' : '';
   mapStatus.textContent = 'O ponto azul indica sua localização.'+precision;
   useGps.disabled = !hasAccuracy || accuracy > 100;
   if (useGps.disabled) mapStatus.textContent += ' Marque o polo pelo mapa ou tente obter uma localização mais precisa.';
  }
  function unavailable() {
   if (request === gpsRequest) {
    mapStatus.textContent = 'Localização indisponível. Confira a permissão ou marque o polo no mapa.';
   }
  }
  useGps.disabled = true;
  mapStatus.textContent = 'Buscando sua localização…';
  if (/\bSE7MeuPonto\/1\b/.test(navigator.userAgent)) {
   try {
    const position = JSON.parse(window.prompt('SE7_POINT_GPS_V1') || 'null');
    if (Number.isFinite(position?.latitude) && Number.isFinite(position?.longitude)) {
     showPosition(position);
     return;
    }
   } catch {
    // The browser can still provide a position if the Android bridge fails.
   }
  }
  if (!navigator.geolocation) return unavailable();
  navigator.geolocation.getCurrentPosition(
   position => showPosition(position.coords), unavailable, {enableHighAccuracy:true, timeout:12000}
  );
 }
 mapToggle.onclick = () => {
  if (!mapPanel.hidden) return closeMap();
  if (!window.L) {
   get('employee-point-location-status').textContent = 'Mapa indisponível. Recarregue a página ou informe as coordenadas.';
   return;
  }
  const center = poloCenter();
  mapPanel.hidden = false;
  mapToggle.textContent = 'Fechar mapa';
  mapToggle.setAttribute('aria-expanded', 'true');
  if (!map) {
   map = L.map(get('employee-point-map'), {maxZoom:19, worldCopyJump:true});
   const tiles = L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
    maxZoom:19, attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
   });
   let tileFailed = false;
   tiles.on('loading', () => {
    tileFailed = false;
    tileStatus.hidden = true;
   });
   tiles.on('tileerror', () => { tileFailed = true; });
   tiles.on('load', () => {
    tileStatus.hidden = !tileFailed;
    tileStatus.textContent = 'Parte do mapa de ruas não carregou. Confira a conexão ou mude o zoom.';
   });
   tiles.addTo(map);
   marker = L.marker([0, 0], {draggable:true, alt:'Local do polo'});
   marker.on('dragend', () => placePolo(marker.getLatLng()));
   circle = L.circle([0, 0], {color:'#1d4ed8', fillOpacity:0.2, interactive:false});
   gpsAccuracy = L.circle([0, 0], {color:'#0284c7', dashArray:'4 4', fillOpacity:0.08, interactive:false});
   gpsMarker = L.circleMarker([0, 0], {radius:7, color:'#fff', fillColor:'#0284c7', fillOpacity:1, interactive:false});
   map.on('click', event => placePolo(event.latlng));
   map.on('dragstart', () => {
    gpsRequest++;
    mapStatus.textContent = '';
   });
  }
  map.invalidateSize();
  map.setView(center || [-0.86, -48.14], center ? 16 : 10);
  drawArea();
  if (center && map.hasLayer(circle)) map.fitBounds(circle.getBounds(), {padding:[28,28], maxZoom:17});
  locate();
 };
 get('employee-point-map-gps').onclick = () => locate(true);
 get('employee-point-map-overview').onclick = () => {
  gpsRequest++;
  if (mapStatus.textContent === 'Buscando sua localização…') mapStatus.textContent = '';
  map.setZoom(Math.max(2, Math.min(map.getZoom()-1, 14)));
 };
 useGps.onclick = () => {
  if (useGps.disabled) return;
  placePolo(gpsMarker.getLatLng());
  mapStatus.textContent = 'Local marcado. Confira o raio e salve a localização.';
 };
 areaButton.onclick = () => {
  gpsRequest++;
  mapStatus.textContent = '';
  if (map.hasLayer(circle)) map.fitBounds(circle.getBounds(), {padding:[28,28], maxZoom:17});
  else map.setView(poloCenter(), 16);
 };
 locationFields.forEach(key => field(key).addEventListener('input', drawArea));

 const locationForm = get('employee-point-location-form');
 const locationListPanel = get('employee-point-location-list-panel');
 const locationPicker = get('employee-point-location-polo');
 const locationListStatus = get('employee-point-location-list-status');

 function renderLocations() {
  const list = get('employee-point-location-list');
  list.replaceChildren();
  for (const location of data.locations.filter(item => item.radius != null)) {
   const card = el('li');
   card.className = 'se7-point-card';
   const header = el('header');
   const identity = el('div');
   identity.append(el('h4', location.name),
    el('p', 'Raio de '+location.radius.toLocaleString('pt-BR')+' m'));
   const editArea = el('button', 'Editar localização');
   editArea.type = 'button';
   editArea.className = 'se7-point-edit';
   editArea.onclick = () => editLocation(location.id);
   header.append(identity, editArea);
   card.append(header);
   list.append(card);
  }
  locationListStatus.textContent = list.children.length ? '' : 'Nenhum polo com localização cadastrada.';
 }

 function editLocation(poloId = '') {
  locationForm.hidden = false;
  locationListPanel.hidden = true;
  locationPicker.value = poloId;
  get('employee-point-location-heading').textContent = poloId ? 'Editar localização' : 'Configurar localização';
  get('employee-point-location-heading').focus();
  void loadLocation();
 }
 function closeLocation(focus = false) {
  locationVersion++;
  closeMap();
  locationForm.hidden = true;
  locationListPanel.hidden = false;
  if (focus) get('employee-point-location-new').focus();
 }
 function showView(view) {
  for (const name of ['schedules', 'locations']) {
   get('employee-point-'+name).hidden = name !== view;
   get('employee-point-view-'+name).setAttribute('aria-pressed', String(name === view));
  }
 }
 for (const view of ['schedules', 'locations']) {
  get('employee-point-view-'+view).onclick = () => showView(view);
 }
 get('employee-point-location-new').onclick = () => editLocation();
 get('employee-point-location-cancel').onclick = () => closeLocation(true);

 async function loadLocation() {
  const version = ++locationVersion;
  closeMap();
  mapToggle.disabled = true;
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
   locationFields.forEach(key => { get('employee-point-' + key).value = area?.[key] ?? (key === 'radius' ? field(key).min : ''); });
   save.disabled = false;
   mapToggle.disabled = false;
  } catch (error) { if (version === locationVersion) status.textContent = error.message; }
 }
 get('employee-point-location-polo').onchange = loadLocation;
 get('employee-point-location-form').onsubmit = async event => {
  event.preventDefault();
  const save = get('employee-point-location-save');
  if (save.disabled) return;
  const version = locationVersion;
  const location = data.locations.find(item => item.id === locationPicker.value);
  const status = get('employee-point-location-status');
  save.disabled = true;
  try {
   const fields = Object.fromEntries(locationFields.map(key => [key, get('employee-point-' + key).valueAsNumber]));
   await SE7.api('employee-point-location-save', {poloId:location.id, ...fields});
   const saved = data.locations.find(item => item.id === location.id);
   if (saved) saved.radius = fields.radius;
   renderLocations();
   if (version === locationVersion) {
    closeLocation(true);
    locationListStatus.textContent = 'Localização salva para '+location.name+'.';
   }
  } catch (error) { if (version === locationVersion) status.textContent = error.message; }
  finally { if (version === locationVersion) save.disabled = false; }
 };
 get('employee-point-employee').onchange = refreshLink;
 window.SE7EmployeePoint = {open() {
  get('employee-point-form').hidden = true;
  closeLocation();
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
