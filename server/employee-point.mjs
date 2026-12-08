import {normalizeWeeklySchedule} from '../assets/se7-work-schedule-policy.js';

const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const validId = id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id);
const active = row => row && row.active !== false && !row.deletedAt && !row.mergedInto;
const poloIds = row => [...new Set([...(row.poloIds || []), row.poloId].filter(validId))];
function weeklySchedule(row) {
 if (!Array.isArray(row.weeklySchedule)) return [];
 try { return normalizeWeeklySchedule(row.weeklySchedule); }
 catch { return []; }
}

export async function employeePoint(db, body, user) {
 if (user.role !== 'master') fail(403, 'Configuração de ponto exclusiva do Master.');
 const links = db.collection('se7EmployeePoint');
 if (body.action === 'employee-point-list') {
  const [employees, polos, schedules] = await Promise.all([
   db.collection('teachers').get(), db.collection('polos').get(), links.get()
  ]);
  const collaborators = employees.docs.filter(snap => active(snap.data())).map(snap => {
   const row = snap.data();
   return {id: snap.id, name: row.fullname || 'Colaborador', role: row.cargo || '', poloIds: poloIds(row), weeklySchedule: weeklySchedule(row)};
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const locations = polos.docs.filter(snap => active(snap.data())).map(snap => {
   const row = snap.data();
   return {id: snap.id, name: row.name || row.nome || snap.id};
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const activeIds = new Set(collaborators.map(row => row.id));
  return {collaborators, locations, schedules: schedules.docs.filter(snap => activeIds.has(snap.id)).map(snap => {
   const {employeeId, poloId, effectiveFrom, revision} = snap.data();
   return {employeeId, poloId, effectiveFrom, revision};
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
  const schedule = {employeeId, poloId, effectiveFrom, revision: revision + 1, updatedBy: user.uid, updatedAt: new Date().toISOString()};
  if (prior) tx.set(ref.collection('history').doc(String(prior.revision)), prior);
  tx.set(ref, schedule);
  return {ok: true};
 });
}
