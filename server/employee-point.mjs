import {createHash, randomUUID} from 'node:crypto';
import {normalizeWeeklySchedule} from '../assets/se7-work-schedule-policy.js';
import {isPointJustification,listPointJustifications,pointJustification} from './employee-point-justification.mjs';

const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const validId = id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id);
const active = row => row && row.active !== false && !row.deletedAt && !row.mergedInto;
const poloIds = row => [...new Set([...(row.poloIds || []), row.poloId].filter(validId))];
function weeklySchedule(row) {
 if (!Array.isArray(row.weeklySchedule)) return [];
 try { return normalizeWeeklySchedule(row.weeklySchedule); }
 catch { return []; }
}

const minRadius = 10, maxRadius = 500;
const gpsNumber = (value, min, max) => Number.isFinite(value) && value >= min && value <= max;
const gpsCoordinates = value => gpsNumber(value?.latitude, -90, 90) && gpsNumber(value?.longitude, -180, 180);

export function locationStatus(area, reading, now, allowImprecision = false) {
 if (!gpsCoordinates(area) || !gpsNumber(area.radius, minRadius, maxRadius)) return 'unconfigured';
 if (!gpsCoordinates(reading) || !gpsNumber(reading.accuracy, 1, 100) ||
     !gpsNumber(reading.capturedAt, now - 30000, now + 5000)) return 'unavailable';
 const rad = Math.PI / 180;
 const latitude = (reading.latitude - area.latitude) * rad;
 const longitude = (reading.longitude - area.longitude) * rad;
 const h = Math.sin(latitude / 2) ** 2 + Math.cos(area.latitude * rad) *
  Math.cos(reading.latitude * rad) * Math.sin(longitude / 2) ** 2;
 const distance = 12742000 * Math.asin(Math.sqrt(Math.min(1, h)));
 if (distance + (allowImprecision ? 0 : reading.accuracy) <= area.radius) return 'inside';
 if (distance - reading.accuracy > area.radius) return 'outside';
 return 'uncertain';
}

const validDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value) &&
 Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;

export function specialScheduleForDate(exceptions, date) {
 return (exceptions || []).find(period => period.from <= date && date <= period.to);
}

function scheduleForDay(schedule, exceptions, date) {
 const exception = specialScheduleForDate(exceptions,date);
 if (exception) return {kind:exception.kind,periods:exception.periods ?? []};
 const weekday = new Date(date+'T12:00:00Z').getUTCDay();
 return {kind:'regular',periods:schedule.length ? schedule.find(row=>row.day===weekday)?.periods || [] : null};
}

function collaboratorDetails(row) {
 const field = key => typeof row[key] === 'string' ? row[key].trim() : '';
 const birthDate = row.birthDate ?? row.dataNascimento ?? row.nascimento;
 return {
  role:field('cargo'),
  cpf:field('cpf'),
  rg:field('rg'),
  birthDate:validDate(birthDate) ? birthDate : '',
  street:field('street'),number:field('number'),complement:field('complement'),
  neighborhood:field('neighborhood'),city:field('city'),state:field('state'),cep:field('cep'),
  admissionDate:validDate(row.admissionDate) ? row.admissionDate : ''
 };
}

function scheduledWorkload(month, schedule, exceptions, effectiveFrom, today) {
 if (!schedule?.length) return null;
 const minutesAt = time => Number(time.slice(0,2))*60 + Number(time.slice(3));
 const duration = periods => periods.reduce((sum,{start,end})=>sum + minutesAt(end) - minutesAt(start),0);
 const weeklyMinutes = schedule.reduce((sum,{periods})=>sum + duration(periods),0);
 let monthlyMinutes = 0;
 let accruedMinutes = 0;
 const scheduledDays = [];
 for (const day=new Date(month+'-01T12:00:00Z'); day.toISOString().startsWith(month); day.setUTCDate(day.getUTCDate()+1)) {
  const date = day.toISOString().slice(0,10);
  if (date < effectiveFrom) continue;
  const {periods} = scheduleForDay(schedule,exceptions,date);
  const minutes = duration(periods);
  monthlyMinutes += minutes;
  if (date <= today) accruedMinutes += minutes;
  if (date < today && minutes) scheduledDays.push(date);
 }
 return {weeklyMinutes,monthlyMinutes,accruedMinutes,scheduledDays};
}

async function saveSpecialSchedule(db, links, body, user) {
 const {employeeId, revision, exception} = body;
 if (!validId(employeeId) || !Number.isInteger(revision) || !exception) fail(400, 'Confira o vínculo e o período.');
 const {id, kind, from, to, start, end} = exception;
 if ((id && !validId(id)) || !['special','recess'].includes(kind) || !validDate(from) || !validDate(to) || from > to)
  fail(400, 'Informe um período válido, com início e fim.');
 const periods = kind === 'special' ? normalizeWeeklySchedule([{day:1,periods:[{start,end}]}])[0].periods : [];
 const replacement = {id:id || randomUUID(),kind,from,to,periods};
 const ref = links.doc(employeeId);
 return db.runTransaction(async tx => {
  const snapshot = await tx.get(ref);
  const prior = snapshot.data();
  if (!prior || prior.revision !== revision) fail(409, 'O vínculo mudou. Atualize a lista de colaboradores antes de salvar.');
  const exceptions = prior.exceptions || [];
  if (id && !exceptions.some(period => period.id === id)) fail(404, 'Período não encontrado.');
  const others = exceptions.filter(period => period.id !== id);
  if (others.some(period => period.from <= to && from <= period.to))
   fail(409, 'Já existe uma escala especial ou recesso nessas datas. Ajuste o período existente.');
  if (others.length >= 250) fail(409, 'Limite de períodos atingido para este vínculo.');
  tx.set(ref.collection('history').doc(String(revision)), prior);
  tx.update(ref,{exceptions:[...others,replacement].sort((a,b)=>a.from.localeCompare(b.from)),
   revision:revision+1,updatedBy:user.uid,updatedAt:new Date().toISOString()});
  return {ok:true};
 });
}

export async function employeePoint(db, body, user) {
 if (user.role !== 'master') fail(403, 'Configuração de ponto exclusiva do Master.');
 const links = db.collection('se7EmployeePoint');
 if (body.action === 'employee-point-special-save') return saveSpecialSchedule(db,links,body,user);
 if (['employee-point-location-get','employee-point-location-save'].includes(body.action)) {
  if (!validId(body.poloId)) fail(400, 'Selecione um polo válido.');
  const polo = await db.collection('polos').doc(body.poloId).get();
  if (!active(polo.data())) fail(404, 'Polo indisponível.');
  const ref = db.collection('se7PointLocations').doc(body.poloId);
  if (body.action === 'employee-point-location-get') return {area: (await ref.get()).data() || null};
  const {latitude, longitude, radius} = body;
  if (!gpsCoordinates(body) || !gpsNumber(radius, minRadius, maxRadius)) fail(400, `Confira as coordenadas e informe um raio entre ${minRadius} e ${maxRadius} metros.`);
  await ref.set({latitude, longitude, radius, updatedBy:user.uid, updatedAt:new Date().toISOString()});
  return {ok:true};
 }
 if (body.action === 'employee-point-list') {
  const [employees, polos, schedules, areas] = await Promise.all([
   db.collection('teachers').get(), db.collection('polos').get(), links.get(), db.collection('se7PointLocations').get()
  ]);
  const collaborators = employees.docs.filter(snap => active(snap.data())).map(snap => {
   const row = snap.data();
   return {id: snap.id, name: row.fullname || 'Colaborador', role: row.cargo || '', poloIds: poloIds(row), weeklySchedule: weeklySchedule(row)};
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const radii = new Map(areas.docs.flatMap(snap => {
   const area = snap.data();
   return gpsCoordinates(area) && gpsNumber(area.radius, minRadius, maxRadius) ? [[snap.id, area.radius]] : [];
  }));
  const locations = polos.docs.filter(snap => active(snap.data())).map(snap => {
   const row = snap.data();
   return {id: snap.id, name: row.name || row.nome || snap.id, radius: radii.get(snap.id) ?? null};
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const activeIds = new Set(collaborators.map(row => row.id));
  return {collaborators, locations, schedules: schedules.docs.filter(snap => activeIds.has(snap.id)).map(snap => {
   const {employeeId, poloId, effectiveFrom, revision, exceptions=[]} = snap.data();
   return {employeeId, poloId, effectiveFrom, revision, exceptions};
  })};
 }

 const {employeeId, poloId, effectiveFrom, revision} = body;
 if (!validId(employeeId) || !validId(poloId)) fail(400, 'Selecione um colaborador e um polo.');
 if (typeof effectiveFrom !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) fail(400, 'Informe a data de início.');
 const date = new Date(effectiveFrom + 'T12:00:00Z');
 if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== effectiveFrom) fail(400, 'Data de início inválida.');
 if (!Number.isInteger(revision) || revision < 0) fail(400, 'Versão da escala inválida.');
 const ref = links.doc(employeeId);
 return db.runTransaction(async tx => {
  const [employee, polo, old] = await Promise.all([
   tx.get(db.collection('teachers').doc(employeeId)), tx.get(db.collection('polos').doc(poloId)), tx.get(ref)
  ]);
  if (!active(employee.data()) || !active(polo.data())) fail(409, 'Selecione um colaborador e um polo ativos.');
  if (!weeklySchedule(employee.data()).length) fail(409, 'Horário não registrado. Confira Admissão e jornada semanal na aba Colaboradores.');
  if (!poloIds(employee.data()).includes(poloId)) fail(409, 'Confira os polos cadastrados na ficha do colaborador.');
  const prior = old.data();
  if ((prior?.revision || 0) !== revision) fail(409, 'A escala mudou. Feche esta janela e abra novamente.');
  const schedule = {...(prior?.exceptions?{exceptions:prior.exceptions}:{}),employeeId, poloId, effectiveFrom, revision: revision + 1, updatedBy: user.uid, updatedAt: new Date().toISOString()};
  if (prior) tx.set(ref.collection('history').doc(String(prior.revision)), prior);
  tx.set(ref, schedule);
  return {ok: true};
 });
}

export function nextPointKind(periods, marks) {
 const last = marks.reduce((latest, mark) => !latest || mark.at > latest.at ? mark : latest, null);
 if (!last) return 'entrada';
 if (last.kind === 'saida') return null;
 if (last.kind === 'saida_intervalo') return 'retorno';
 const completedBreaks = marks.filter(mark => mark.kind === 'retorno').length;
 return completedBreaks < periods.length - 1 ? 'saida_intervalo' : 'saida';
}

const pointLocationErrors = {
 outside:'Seu registro não será efetivado pois você não está no local de trabalho.',
 uncertain:'Seu registro não foi efetivado. A localização está imprecisa para confirmar que você está no local de trabalho. Aguarde e tente novamente.',
 unavailable:'Seu registro não foi efetivado. Ative a localização precisa e permita o acesso ao GPS para tentar novamente.',
 unconfigured:'Seu registro não foi efetivado. A localização deste polo ainda precisa ser configurada pelo Master.'
};
const validRequestId = id => typeof id === 'string' && /^[a-f\d-]{36}$/.test(id);
const readingKey = (area, reading) => createHash('sha256').update(JSON.stringify([
 area.latitude, area.longitude, area.radius, reading.latitude, reading.longitude, reading.accuracy, reading.capturedAt
])).digest('hex');
const localDate = instant => instant.toLocaleDateString('en-CA', {timeZone:'America/Fortaleza'});
const staffRoles = ['secretaria', 'financeiro', 'professor'];

export async function employeePunch(db, body, user) {
 const preview = body.action === 'employee-point-preview';
 const monthlyHistory = body.action === 'employee-point-history';
 const justification = isPointJustification(body.action);
 const managing = preview || monthlyHistory || (justification && (body.action.endsWith('-decide') ||
  (body.action.endsWith('-file') && user.role === 'master')));
 if (managing && user.role !== 'master') fail(403, 'Consulta gerencial exclusiva do Master.');
 if (!managing && !staffRoles.includes(user.role)) fail(403, 'Registro pessoal exclusivo do perfil de funcionário.');
 let id = managing ? body.employeeId : user.profile?.teacherId;
 if (preview) {
  if (!validId(body.targetUid)) fail(400, 'Selecione o perfil do colaborador.');
  const target = (await db.collection('se7Staff').doc(body.targetUid).get()).data();
  if (!target || target.disabled || target.accessAuthorized === false || !staffRoles.includes(target.perfil)) {
   fail(403, 'Este perfil está indisponível.');
  }
  id = target.teacherId;
 }
 if (!validId(id)) fail(403, 'Seu acesso precisa estar vinculado à ficha de colaborador pelo Master.');
 const employeeRef = db.collection('teachers').doc(id);
 const linkRef = db.collection('se7EmployeePoint').doc(id);
 const punches = db.collection('se7EmployeePunches').doc(id);
 const entries = punches.collection('entries');
 const now = new Date();
 const date = localDate(now);
 const month = monthlyHistory ? body.month ?? date.slice(0,7) : null;
 const validMonth = month => typeof month === 'string' && /^[1-9]\d{3}-(0[1-9]|1[0-2])$/.test(month) && month <= date.slice(0,7);
 if (monthlyHistory && !validMonth(month))
  fail(400, 'Selecione uma competência válida.');

 async function context(read, includeExceptions = false) {
  const [employee, link] = await Promise.all([read(employeeRef), read(linkRef)]);
  const row = employee.data(), enrollment = link.data();
  if (!active(row) || !enrollment) fail(403, 'Aguarde o Master vincular seu cadastro em Ponto do colaborador.');
  const polo = await read(db.collection('polos').doc(enrollment.poloId));
  const schedule = weeklySchedule(row);
  const ready = enrollment.effectiveFrom <= date && active(polo.data()) &&
   poloIds(row).includes(enrollment.poloId) && schedule.length > 0;
  const daySchedule = scheduleForDay(schedule,enrollment.exceptions,date);
  return {ready, date, name:row.fullname || 'Colaborador', poloId:enrollment.poloId,
   poloName:polo.data()?.name || '', effectiveFrom:enrollment.effectiveFrom,
   scheduleKind:daySchedule.kind,
   ...(includeExceptions ? {exceptions:enrollment.exceptions,schedule,collaborator:collaboratorDetails(row)} : {}),
   periods:daySchedule.periods || []};
 }

 if (justification) return pointJustification(db,punches,body,user,{context,today:date,validDate,validMonth,validRequestId});
 const checkRef = punches.collection('gpsChecks').doc('latest');
 if (body.action === 'employee-point-location-check') {
  if (!validRequestId(body.requestId)) fail(400, 'Reabra a janela de registro de ponto.');
  return db.runTransaction(async tx => {
   const current = await context(ref => tx.get(ref));
   if (!current.ready) fail(409, 'Confira o vínculo, o polo e a jornada com o Master.');
   const [areaSnap, checkSnap] = await Promise.all([
    tx.get(db.collection('se7PointLocations').doc(current.poloId)), tx.get(checkRef)
   ]);
   const area = areaSnap.data(), reading = body.location, instant = now.getTime();
   const status = locationStatus(area, reading, instant);
   const eligible = status === 'uncertain' && reading.accuracy <= area.radius && locationStatus(area, reading, instant, true) === 'inside';
   if (!eligible) {
    if (checkSnap.exists) tx.delete(checkRef);
    return {status, radius:status === 'uncertain' ? area.radius : null, message:pointLocationErrors[status] || ''};
   }
   const previous = checkSnap.data();
   const sameSession = previous?.requestId === body.requestId && previous.poloId === current.poloId &&
    previous.areaRevision === (area.updatedAt || '') && instant - previous.checkedAt < 120000;
   const key = readingKey(area, reading);
   const released = sameSession && (
    reading.capturedAt > previous.capturedAt || (previous.released && previous.key === key)
   );
   if (!sameSession || reading.capturedAt > previous.capturedAt) {
    tx.set(checkRef, {requestId:body.requestId, poloId:current.poloId, areaRevision:area.updatedAt || '',
     capturedAt:reading.capturedAt, checkedAt:instant, key, released});
   }
   return {status:released ? 'inside' : status, radius:area.radius, released, eligible};
  });
 }

 if (body.action === 'employee-point-punch') {
  if (!validRequestId(body.requestId)) fail(400, 'Confira o tipo de marcação.');
  const ref = entries.doc(body.requestId);
  return db.runTransaction(async tx => {
   const [previous, state] = await Promise.all([tx.get(ref), tx.get(punches)]);
   if (previous.exists) return {mark:previous.data()};
   const current = await context(ref => tx.get(ref));
   if (!current.ready) fail(409, 'O vínculo ainda não está pronto para marcações. Confira a data, o polo e a jornada com o Master.');
   const last = state.data()?.last;
   const today = await tx.get(entries.where('date','==',date));
   const kind = nextPointKind(current.periods,today.docs.map(doc=>doc.data()));
   if (!kind) fail(409, 'Todas as marcações de hoje já foram registradas.');
   if (body.kind !== kind) fail(409, 'A próxima marcação mudou. Feche a janela e abra Registrar ponto novamente.');
   if (last?.date === date && now.getTime() - Date.parse(last.at) < 60000)
    fail(409, 'Uma marcação acabou de ser registrada. Aguarde um minuto antes da próxima.');
   const area = await tx.get(db.collection('se7PointLocations').doc(current.poloId));
   const location = locationStatus(area.data(), body.location, now.getTime());
   let gpsException = false;
   if (location === 'uncertain') {
    const check = (await tx.get(checkRef)).data();
    gpsException = !!check?.released && check.requestId === body.requestId && check.poloId === current.poloId &&
     check.key === readingKey(area.data(), body.location) &&
     locationStatus(area.data(), body.location, now.getTime(), true) === 'inside';
   }
   if (location !== 'inside' && !gpsException) fail(403, pointLocationErrors[location]);
   const mark = {kind, at:now.toISOString(), date, employeeName:current.name, poloId:current.poloId, poloName:current.poloName, location, scheduleKind:current.scheduleKind,
    scheduledPeriods:current.periods,...(gpsException ? {gpsException:'repeat-imprecise-reading'} : {})};
   if (gpsException) tx.delete(checkRef);
   tx.create(ref, mark);
   tx.set(punches, {last:mark});
   return {mark};
  });
 }
 const query = monthlyHistory
  ? entries.where('date','>=',month+'-01').where('date','<=',month+'-31').orderBy('date','desc')
  : entries.orderBy('at','desc').limit(80);
 const [{exceptions,schedule,...current}, history, justifications] = await Promise.all([
  context(ref => ref.get(),monthlyHistory), query.get(), monthlyHistory ? listPointJustifications(punches,month) : null
 ]);
 const marks=history.docs.map(doc=>doc.data());
 if (monthlyHistory) {
  return {...current,month,justifications,workload:scheduledWorkload(month,schedule,exceptions,current.effectiveFrom,date),marks:marks.map(mark=>{
   const planned = scheduleForDay(schedule,exceptions,mark.date);
   const scheduleKind = mark.scheduleKind || planned.kind;
   return {...mark,scheduleKind,scheduledPeriods:mark.scheduledPeriods ?? (scheduleKind===planned.kind ? planned.periods : null)};
  })};
 }
 return {...current, marks, nextKind:nextPointKind(current.periods,marks.filter(mark=>mark.date===date))};
}
