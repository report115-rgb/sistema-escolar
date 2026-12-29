const maxPdfBytes = 2 * 1024 * 1024;
const partBytes = 512 * 1024;
const prefix = 'employee-point-justification-';
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };

export const isPointJustification = action => action.startsWith(prefix);
export const pointJustifications = punches => punches.collection('justifications');

function summary({date, reason, state, submittedAt, decidedAt, requestId}) {
 return {date, reason, state, submittedAt, decidedAt:decidedAt || null, requestId};
}

export async function listPointJustifications(punches, month) {
 const matches = await pointJustifications(punches)
  .where('date','>=',month+'-01').where('date','<=',month+'-31').orderBy('date').get();
 return matches.docs.map(doc=>summary(doc.data()));
}

function pdfBytes(file) {
 const base64 = file?.base64;
 if (typeof base64 !== 'string' || base64.length > Math.ceil(maxPdfBytes / 3) * 4 ||
     !/^[A-Za-z0-9+/]+={0,2}$/.test(base64) || base64.length % 4 !== 0)
  fail(400,'Anexe um documento PDF de até 2 MB.');
 const bytes = Buffer.from(base64,'base64');
 if (bytes.length > maxPdfBytes || !/^%PDF-\d\.\d/.test(bytes.subarray(0,8).toString('ascii')) ||
     !/%%EOF\s*$/.test(bytes.subarray(-1024).toString('latin1')))
  fail(400,'O documento precisa ser um PDF válido de até 2 MB.');
 return bytes;
}

export async function pointJustification(db, punches, body, user, {context, today, validDate, validMonth, validRequestId}) {
 const operation = body.action.slice(prefix.length);
 if (operation === 'list') {
  await context(ref=>ref.get());
  if (!validMonth(body.month)) fail(400,'Selecione uma competência válida.');
  return {justifications:await listPointJustifications(punches,body.month)};
 }
 const {date, requestId} = body;
 if (!validDate(date) || date > today) fail(400,'Informe a data da ausência.');
 if (!validRequestId(requestId)) fail(400,'Reabra a justificativa e tente novamente.');
 const ref = pointJustifications(punches).doc(date);
 const proof = ref.collection('proofs').doc(requestId);

 if (operation === 'file') {
  await context(ref=>ref.get());
  const [current, file] = await Promise.all([ref.get(),proof.get()]);
  const metadata = file.data();
  if (current.data()?.requestId !== requestId || !metadata) fail(404,'Comprovante não encontrado. Atualize a consulta.');
  const parts = await db.getAll(...Array.from({length:metadata.parts},(_,index)=>proof.collection('parts').doc(String(index))));
  if (parts.some(part=>!part.exists)) fail(503,'Comprovante indisponível. Tente novamente.');
  const bytes = Buffer.concat(parts.map(part=>Buffer.from(part.data().bytes)));
  if (bytes.length !== metadata.size) fail(503,'Comprovante indisponível. Tente novamente.');
  return {base64:bytes.toString('base64')};
 }
 if (operation === 'decide') {
  if (user.role !== 'master') fail(403,'Análise exclusiva do Master.');
  if (!['approved','rejected'].includes(body.decision)) fail(400,'Escolha uma decisão válida.');
  return db.runTransaction(async tx=>{
   await context(ref=>tx.get(ref));
   const value = (await tx.get(ref)).data();
   if (value?.requestId !== requestId) fail(409,'A justificativa mudou. Atualize a consulta.');
   if (value.state === body.decision) return {justification:summary(value)};
   if (value.state !== 'pending') fail(409,'Esta justificativa já foi analisada.');
   const decision = {state:body.decision, decidedAt:new Date().toISOString(), decidedBy:user.uid};
   tx.update(ref,decision);
   tx.update(proof,decision);
   return {justification:summary({...value,...decision})};
  });
 }
 if (operation !== 'save') fail(400,'Operação inválida.');
 const reason = typeof body.reason === 'string' ? body.reason.trim().replace(/\s+/g,' ') : '';
 if (!reason || reason.length > 300 || /[\x00-\x1f<>]/.test(reason)) fail(400,'Informe o motivo em até 300 caracteres.');
 const bytes = pdfBytes(body.file);

 return db.runTransaction(async tx=>{
  const current = await context(ref=>tx.get(ref));
  if (date < current.effectiveFrom) fail(400,'A data antecede o vínculo no ponto.');
  const previous = (await tx.get(ref)).data();
  if (previous?.requestId === requestId) return {justification:summary(previous)};
  if (previous && previous.state !== 'rejected') fail(409,'Já existe uma justificativa para esta data. Consulte a situação.');
  const value = {date, reason, requestId, state:'pending', submittedAt:new Date().toISOString(), submittedBy:user.uid};
  tx.create(proof,{...value,size:bytes.length,parts:Math.ceil(bytes.length/partBytes)});
  for (let offset=0; offset<bytes.length; offset+=partBytes) {
   const part = proof.collection('parts').doc(String(offset/partBytes));
   tx.create(part,{bytes:bytes.subarray(offset,offset+partBytes)});
  }
  tx.set(ref,value);
  return {justification:summary(value)};
 });
}
