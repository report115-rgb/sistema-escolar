import {createHash,randomUUID} from 'node:crypto';

const subscriptions = 'se7MatrizPushSubscriptions';
const consultantSubscriptions = 'se7ConsultantPushSubscriptions';
const consultantPath = '/app-consultor.html';
const events = 'se7MatrizPushEvents';
const payoutRequests = 'se7EjaCommissionRequests';
const payoutCategory = 'consultant-payout';
const payoutMessage = 'Novo repasse Pix solicitado';
const pointCategory = 'employee-point';
const pointMessage = 'Ponto registrado';
const categories = {
 [payoutCategory]: [payoutMessage, true],
 [pointCategory]: [pointMessage, true],
 course: ['Novo curso cadastrado', true],
 'exam-ready': ['Uma avaliação está pronta no Matriz.', true],
 consultant: ['Nova solicitação de Consultor EJA', true],
 missing: ['Matrícula com documentação faltante', true],
 document: ['Novo documento aguardando análise', false],
 justification: ['Nova justificativa de falta', false],
 payment: ['Pagamento confirmado', false],
 eja: ['Nova atualização da EJA', false],
 'consultant-enrollment': ['Nova matrícula pela sua indicação', false]
};
const payoutTitle = request => {
 const name = typeof request.consultantName === 'string'
  ? request.consultantName.replace(/\s+/g,' ').trim().slice(0,110) : '';
 return name ? payoutMessage+' · '+name : payoutMessage;
};
const hash = text => createHash('sha256').update(text).digest('hex');
const reject = (status, message) => { throw Object.assign(new Error(message), {status}); };
const loadWebPush = async () => (await import('web-push')).default;

function endpointOf(value) {
 if (typeof value !== 'string' || value.length > 2048) reject(400, 'Inscrição de notificações inválida.');
 let url;
 try { url = new URL(value); } catch { reject(400, 'Inscrição de notificações inválida.'); }
 const host = url.hostname;
 if (url.protocol !== 'https:' || url.username || url.password || url.port || url.hash ||
     !(host === 'fcm.googleapis.com' || host === 'updates.push.services.mozilla.com' ||
       host === 'web.push.apple.com' || host.endsWith('.push.apple.com'))) {
  reject(400, 'Serviço de notificações do navegador incompatível.');
 }
 return url.href;
}

async function keys(db, webPush) {
 const ref = db.collection('se7MatrizPushPrivate').doc('vapid');
 return db.runTransaction(async tx => {
  const snapshot = await tx.get(ref);
  if (snapshot.exists) return snapshot.data();
  const generated = webPush.generateVAPIDKeys();
  tx.create(ref, generated);
  return generated;
 });
}

function deliverDevicePush(webPush,vapid,device,payload,ttl){
 return webPush.sendNotification({endpoint:endpointOf(device.endpoint),keys:device.keys},JSON.stringify(payload),{
  TTL:ttl,timeout:3500,vapidDetails:{subject:'https://sistema-escolar-ten-mu.vercel.app',...vapid}
 });
}

export async function matrizPushAction(db, b, user) {
 const consultant = user.role === 'consultor';
 if (user.role !== 'master' && !consultant) reject(403,'Notificações indisponíveis para este perfil.');
 if (b.action === 'matriz-push-feed') {
  if (consultant) reject(403,'Central exclusiva do Master.');
  const [snapshot,pending] = await Promise.all([
   db.collection(events).orderBy('at','desc').limit(40).get(),
   db.collection(payoutRequests).where('state','==','requested').limit(40).get()
  ]);
  const rows = new Map(snapshot.docs.map(doc => [doc.id,{...doc.data(),id:doc.id}]));
  for (const doc of pending.docs) {
   const request = doc.data();
   const id = hash(payoutCategory+':'+doc.id);
   if (!rows.has(id) && typeof request.at === 'string') {
    rows.set(id,{id,at:request.at,category:payoutCategory,title:payoutTitle(request)});
   }
  }
  return {hasPendingPayouts:pending.docs.length>0,rows:[...rows.values()].sort((a,b)=>b.at.localeCompare(a.at)).slice(0,40)
   .map(({id,at,category,title}) => ({id,at,category,title}))};
 }
 if (b.action === 'matriz-push-key') return {publicKey:(await keys(db, await loadWebPush())).publicKey};
 if (!['matriz-push-subscribe','matriz-push-unsubscribe','matriz-push-status','matriz-push-test'].includes(b.action)) reject(400,'Operação desconhecida.');
 const endpoint = endpointOf(b.subscription?.endpoint || b.endpoint);
 const ref = db.collection(consultant ? consultantSubscriptions : subscriptions).doc(hash(endpoint));
 if (b.action === 'matriz-push-status') return {enabled:(await ref.get()).data()?.uid === user.uid};
 if (b.action === 'matriz-push-test') {
  const now=Date.now();
  const device=await db.runTransaction(async tx=>{
   const current=(await tx.get(ref)).data();
   if(current?.uid!==user.uid)reject(404,'Ative as notificações neste dispositivo antes de testar.');
   if(now-(current.lastTestAt||0)<30000)reject(429,'Aguarde 30 segundos antes de enviar outro teste.');
   tx.set(ref,{lastTestAt:now},{merge:true});
   return current;
  });
  try{
   const webPush=await loadWebPush();
   const vapid=await keys(db,webPush);
   await deliverDevicePush(webPush,vapid,device,
    {id:randomUUID(),category:'test',message:'Notificação de teste do Sistema SE7.',path:device.path},120);
  }catch(error){
   if([404,410].includes(error.statusCode))reject(409,'A inscrição expirou. Desative e ative as notificações novamente.');
   reject(502,'O serviço do navegador não aceitou o teste. Tente novamente em instantes.');
  }
  return {sent:true};
 }
 if (b.action === 'matriz-push-unsubscribe') {
  await db.runTransaction(async tx => {
   if ((await tx.get(ref)).data()?.uid === user.uid) tx.delete(ref);
  });
  return {enabled:false};
 }
 const {p256dh,auth} = b.subscription.keys || {};
 if (!/^[A-Za-z0-9_-]{87}$/.test(p256dh || '') || !/^[A-Za-z0-9_-]{22}$/.test(auth || '')) {
  reject(400, 'Chaves de notificações inválidas.');
 }
 const path = consultant ? consultantPath : b.path === '/matriz-se7-index.html' ? b.path : '/index.html';
 await db.runTransaction(async tx=>{
  const current=(await tx.get(ref)).data();
  tx.set(ref,{uid:user.uid,endpoint,keys:{p256dh,auth},path,updatedAt:new Date().toISOString(),
   ...(current?.uid===user.uid&&current.lastTestAt?{lastTestAt:current.lastTestAt}:{})});
 });
 return {enabled:true};
}

async function canReceive(db, auth, uid, consultant) {
 const account = await auth.getUser(uid).catch(error => {
  if (error.code === 'auth/user-not-found') return null;
  throw error;
 });
 if (!account || account.disabled) return false;
 if (consultant) return (await db.collection('se7EjaConsultants').doc(uid).get()).data()?.active === true;
 if (uid === process.env.SE7_MASTER_UID) return true;
 const staff = (await db.collection('se7Staff').doc(uid).get()).data();
 if (staff?.perfil !== 'master' || staff.disabled || staff.masterAccess !== true ||
     staff.accessAuthorized === false || !staff.teacherId) return false;
 const teacher = await db.collection('teachers').doc(staff.teacherId).get();
 return teacher.exists && teacher.data().active !== false;
}

export async function publishMatrizPush(db, auth, category, sourceId, title, recipient) {
 const consultant = category === 'consultant-enrollment';
 if (!sourceId || !Object.hasOwn(categories,category) || consultant !== Boolean(recipient)) return;
 const [message,feed] = categories[category];
 const id = hash(category + ':' + sourceId);
 try {
  // Preserve delivery and feed deduplication across retries of the originating event.
  const ref = db.collection(feed ? events : 'se7MatrizPushReceipts').doc(id);
  const detail = ['payment','exam-ready',payoutCategory,pointCategory].includes(category) && typeof title === 'string'
   ? title.replace(/\s+/g,' ').trim().slice(0,360) : '';
  try {
   const feedTitle = category === pointCategory && detail ? message+' · '+detail : title || message;
   await ref.create({category,feed,title:feed ? feedTitle : message,at:new Date().toISOString()});
  } catch (error) {
   if (error.code === 6) return;
   throw error;
  }
  const collection = db.collection(consultant ? consultantSubscriptions : subscriptions);
  const devices = await (consultant ? collection.where('uid','==',recipient) : collection).get();
  if (devices.empty) return;
  const webPush = await loadWebPush();
  const vapid = await keys(db,webPush);
  const permissions = new Map();
  for (let offset = 0; offset < devices.docs.length; offset += 10) {
   await Promise.allSettled(devices.docs.slice(offset,offset+10).map(async doc => {
    const device = doc.data();
    try {
     if (!permissions.has(device.uid)) permissions.set(device.uid,canReceive(db,auth,device.uid,consultant));
     if (!await permissions.get(device.uid)) return;
     await deliverDevicePush(webPush,vapid,device,
      {id,category,message:detail ? (category === 'payment' ? message+' · '+detail : detail) : message,
       path:device.path,...(detail ? {detail} : {})},3600);
    } catch (error) {
     if ([404,410].includes(error.statusCode)) await db.runTransaction(async tx => {
      if ((await tx.get(doc.ref)).updateTime?.isEqual(doc.updateTime)) tx.delete(doc.ref);
     });
     else console.warn('SE7 Matriz Web Push: entrega indisponível.',error.statusCode || error.code || 'internal');
    }
   }));
  }
 } catch (error) {
  // A falha de uma notificação não deve reverter a operação acadêmica.
  console.warn('SE7 Matriz Web Push: aviso indisponível.',error.code || 'internal');
 }
}

const pointKinds = {
 entrada:'Entrada',saida_intervalo:'Saída para intervalo',retorno:'Retorno do intervalo',saida:'Saída'
};
const pointClock = new Intl.DateTimeFormat('pt-BR',{
 timeZone:'America/Belem',hour:'2-digit',minute:'2-digit',hour12:false
});

export async function publishEmployeePunch(db,auth,employeeId,requestId,mark){
 if(!employeeId||!requestId||!mark?.employeeName||!Object.hasOwn(pointKinds,mark.kind))return;
 const at = new Date(mark.at);
 if(!Number.isFinite(at.getTime()))return;
 const detail = [mark.employeeName,pointKinds[mark.kind]+' às '+pointClock.format(at),mark.poloName]
  .filter(Boolean).join(' · ');
 await publishMatrizPush(db,auth,pointCategory,employeeId+':'+requestId,detail);
}

export async function publishMatrizPayment(db, auth, sourceId, invoice) {
 const studentId = invoice.studentId || invoice.alunoId;
 let name = '';
 if (typeof studentId === 'string' && /^[A-Za-z0-9_.:-]{1,128}$/.test(studentId)) {
  try {
   const student = (await db.collection('students').doc(studentId).get()).data();
   if (student?.partnerId) return;
   name = student?.fullname || student?.nome || '';
  } catch (error) {
   console.warn('SE7 Matriz Web Push: nome do aluno indisponível.',error.code || 'internal');
  }
 }
 name ||= invoice.studentName || invoice.alunoNome || invoice.nomeAluno || '';
 await publishMatrizPush(db,auth,'payment',sourceId,typeof name === 'string' ? name : '');
}

export async function publishConsultantEnrollment(db,auth,studentId) {
 if (!studentId) return;
 try {
  const referral = (await db.collection('se7EjaReferrals').doc(studentId).get()).data();
  if (referral?.consultantId) {
   await publishMatrizPush(db,auth,'consultant-enrollment',studentId,undefined,referral.consultantId);
  }
 } catch(error) {
  console.warn('SE7: não foi possível emitir o aviso de indicação.',error.code || 'internal');
 }
}

export async function publishConsultantPayout(db, auth, requestId) {
 if (!requestId) return;
 try {
  const request = (await db.collection(payoutRequests).doc(requestId).get()).data();
  if (request?.state === 'requested') {
   await publishMatrizPush(db,auth,payoutCategory,requestId,payoutTitle(request));
  }
 } catch (error) {
  console.warn('SE7 Matriz Web Push: solicitação de repasse indisponível.',error.code || 'internal');
 }
}
