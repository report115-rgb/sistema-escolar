const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const validId = id => typeof id === 'string' && /^[\w-]{1,128}$/.test(id);
const clock = value => typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
const active = row => row && row.active !== false && !row.deletedAt && !row.mergedInto;

function validateDays(days) {
 if (!Array.isArray(days) || days.length !== 7) fail(400, 'Informe a escala dos sete dias.');
 const normalized = days.map(shifts => {
  if (!Array.isArray(shifts) || shifts.length > 2) fail(400, 'Informe até dois períodos por dia.');
  return {shifts: shifts.map((shift, index) => {
   if (!clock(shift?.start) || !clock(shift?.end) || shift.start >= shift.end ||
       (index > 0 && shifts[index - 1].end > shift.start)) {
    fail(400, 'Confira os horários de entrada e saída. Os períodos devem seguir a ordem do dia.');
   }
   return {start: shift.start, end: shift.end};
  })};
 });
 if (!normalized.some(day => day.shifts.length)) fail(400, 'Configure pelo menos um dia de trabalho.');
 return normalized;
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
   return {id: snap.id, name: row.fullname || 'Colaborador', role: row.cargo || ''};
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const locations = polos.docs.filter(snap => active(snap.data())).map(snap => {
   const row = snap.data();
   return {id: snap.id, name: row.name || row.nome || snap.id};
  }).sort((a, b) => a.name.localeCompare(b.name, 'pt-BR'));
  const activeIds = new Set(collaborators.map(row => row.id));
  return {collaborators, locations, schedules: schedules.docs.filter(snap => activeIds.has(snap.id)).map(snap => snap.data())};
 }

 const {employeeId, poloId, effectiveFrom, revision} = body;
 if (!validId(employeeId) || !validId(poloId)) fail(400, 'Selecione um colaborador e um polo.');
 if (typeof effectiveFrom !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(effectiveFrom)) fail(400, 'Informe a data de início.');
 const date = new Date(effectiveFrom + 'T12:00:00Z');
 if (!Number.isFinite(+date) || date.toISOString().slice(0, 10) !== effectiveFrom) fail(400, 'Data de início inválida.');
 if (!Number.isInteger(revision) || revision < 0) fail(400, 'Versão da escala inválida.');
 const days = validateDays(body.days);
 const ref = links.doc(employeeId);
 return db.runTransaction(async tx => {
  const [employee, polo, old] = await Promise.all([
   tx.get(db.collection('teachers').doc(employeeId)), tx.get(db.collection('polos').doc(poloId)), tx.get(ref)
  ]);
  if (!active(employee.data()) || !active(polo.data())) fail(409, 'Selecione um colaborador e um polo ativos.');
  const prior = old.data();
  if ((prior?.revision || 0) !== revision) fail(409, 'A escala mudou. Feche esta janela e abra novamente.');
  const schedule = {employeeId, poloId, effectiveFrom, days, revision: revision + 1, updatedBy: user.uid, updatedAt: new Date().toISOString()};
  if (prior) tx.set(ref.collection('history').doc(String(prior.revision)), prior);
  tx.set(ref, schedule);
  return {ok: true};
 });
}
