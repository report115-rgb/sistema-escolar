import {createHash,createHmac,randomBytes} from 'node:crypto';
import {docTypes,validId} from './security.mjs';
import {assertStudent} from './polos.mjs';
const fail=(s,m)=>{throw Object.assign(Error(m),{status:s});};
export const submissionSignature=d=>JSON.stringify([d?.submissionId||'',d?.submittedAt||'',d?.driveUrl||'',d?.fileUrl||'',d?.fileName||'']);
const fileId=url=>{try{const u=new URL(url);if(u.protocol!=='https:'||!['drive.google.com','docs.google.com'].includes(u.hostname))return '';return u.pathname.match(/\/d\/([A-Za-z0-9_-]+)/)?.[1]||u.searchParams.get('id')||'';}catch{return '';}};
function access(u,s){if(!['master','secretaria'].includes(u.role))fail(403,'Análise restrita ao Master e à secretaria.');assertStudent(u,s);}
function config(url,secret){if(!/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec$/.test(url||'')||!secret||secret.length<32)fail(503,'Configure a integração segura de análise do Drive antes de aprovar ou reprovar documentos.');}
const driveReviewErrors = new Map([
 ['Configure a chave de análise nas propriedades do script.', ['KEY_MISSING','A chave de análise precisa ser configurada no Apps Script.']],
 ['Assinatura inválida.', ['KEY_MISMATCH','As chaves de análise do Matriz e do Apps Script precisam coincidir.']],
 ['Este serviço recebe somente documentos.', ['SCRIPT_VERSION','A implantação do Apps Script precisa aceitar a análise de documentos.']],
 ['Envie os dados do documento.', ['SCRIPT_VERSION','A implantação do Apps Script precisa aceitar a análise de documentos.']],
 ['Documento de outro cadastro.', ['FILE_OWNERSHIP','O arquivo está vinculado a outro cadastro ou tipo de documento no Drive.']],
 ['Arquivo fora da pasta de documentos da instituição.', ['FILE_LOCATION','O arquivo está fora da pasta institucional configurada no Drive.']],
 ['Não foi possível confirmar a matrícula da pasta antiga.', ['LEGACY_FOLDER','O Drive não reconheceu a matrícula na pasta antiga do arquivo.']],
 ['Documento já analisado em outra operação.', ['FILE_REVIEWED','O Drive já tem outra análise para este arquivo. Solicite uma conferência.']],
 ['Cadastre o curso antes de aprovar.', ['COURSE_MISSING','Confira o curso cadastrado para o aluno antes de aprovar.']]
]);
async function confirmDriveReview({request,url,secret,payload,job}) {
 let response;
 let result;
 let issue;
 try {
  response=await request(url,{method:'POST',headers:{'Content-Type':'text/plain;charset=utf-8'},
   body:JSON.stringify({action:'document-review',payload,signature:createHmac('sha256',secret).update(payload).digest('base64url')}),
   signal:AbortSignal.timeout(45000)});
  if(response.ok)result=await response.json();
 } catch (error) {
  issue=error?.name==='TimeoutError'?['TIMEOUT','O Drive demorou para responder.']:['RESPONSE','A integração do Drive não retornou uma resposta válida.'];
 }
 if(response?.ok&&result?.status==='sucesso'&&result.operationId===job.id&&result.fileId===job.fileId&&result.decision===job.status)return;
 const [code,message]=issue||driveReviewErrors.get(result?.mensagem)||
  (!response?.ok?['HTTP','O serviço do Drive está indisponível ou recusou a conexão.']:
   ['UNCONFIRMED','O Drive não confirmou a operação. Confira a implantação do Apps Script e o acesso ao arquivo.']);
 console.warn('SE7 Drive: análise pendente',code,response?.status||0);
 fail(503,message+' A análise continua pendente. Confira o documento em Continuar análise.');
}
export async function submitDocument(db,b,u){
 const id=validId(u.role==='aluno'?u.studentId:b.studentId),type=b.type;
 if(!docTypes.includes(type)||typeof b.fileName!=='string'||!b.fileName.trim()||b.fileName.length>180||/[<>\x00-\x1f]/.test(b.fileName)||!fileId(b.url))fail(400,'Documento ou link do Drive inválido.');
 const ref=db.collection('students').doc(id),submissionId=randomBytes(16).toString('hex');
 return db.runTransaction(async tx=>{const snap=await tx.get(ref);if(!snap.exists)fail(404,'Aluno não encontrado.');const student=snap.data();if(u.role!=='aluno')access(u,student);const old=student.documentos?.[type];if(old?.status==='Aprovado')fail(400,'Documento já aprovado. Solicite ajuda à instituição.');if(student.documentReviewLocks?.[type])fail(409,'Há uma análise em conclusão. Aguarde a secretaria concluir antes de reenviar.');const history=Array.isArray(old?.reviewHistory)?[...old.reviewHistory]:[];if(!history.length&&old?.status==='Reprovado'&&old.motivoReprovacao)history.push({status:'Reprovado',motivo:old.motivoReprovacao,reviewedAt:old.reviewedAt||null,reviewedBy:old.reviewedBy||{name:'Secretaria'},submissionId:old.submissionId||'',legacy:true});const document={status:'Pendente',fileName:b.fileName,driveUrl:b.url,submissionId,submittedAt:new Date().toISOString(),motivoReprovacao:'',reviewHistory:history};tx.update(ref,{['documentos.'+type]:document});return {ok:true,submissionId,document};});
}
export async function reviewDocument(db,b,u,{request=fetch,secret=process.env.SE7_DRIVE_REVIEW_SECRET}={}){
 if(!['master','secretaria'].includes(u.role))fail(403,'Acesso restrito.');const id=validId(b.studentId),type=b.type,status=b.status;
 if(!docTypes.includes(type)||!['Aprovado','Reprovado'].includes(status)||typeof b.expected!=='string')fail(400,'Análise inválida.');const reason=status==='Reprovado'?String(b.reason||'').trim():'';if(status==='Reprovado'&&(!reason||reason.length>2000))fail(400,'Informe o motivo da reprovação (até 2000 caracteres).');
 const settings=(await db.collection('config').doc('institution').get()).data()||{},url=String(settings.gdriveUrl||'').trim();config(url,secret);
 const ref=db.collection('students').doc(id),jobId=createHash('sha256').update(id+'|'+type+'|'+b.expected).digest('hex'),jobRef=db.collection('se7DocumentReviewJobs').doc(jobId);
 const attemptId=randomBytes(16).toString('hex');
 const job=await db.runTransaction(async tx=>{
  const [s,j]=await Promise.all([tx.get(ref),tx.get(jobRef)]);
  if(!s.exists)fail(404,'Aluno não encontrado.');
  const student=s.data(),current=student.documentos?.[type],old=j.data();
  access(u,student);
  const changed=old&&(old.status!==status||old.reason!==reason);
  if(old?.state==='done'){
   if(changed)fail(409,'Este documento já teve uma decisão concluída. Atualize a tela.');
   return old;
  }
  if(!current||submissionSignature(current)!==b.expected)fail(409,'O aluno enviou uma nova versão. Atualize e confira o arquivo antes de analisar.');
  if(['Aprovado','Reprovado'].includes(current.status))fail(409,'Este documento já teve uma decisão concluída. Atualize a tela.');
  if(old?.attempt?.expiresAt>Date.now())fail(409,'Este documento está sendo analisado. Aguarde a conclusão.');
  if(changed&&b.reconsider!==true)fail(409,'Use Continuar análise para escolher novamente a decisão deste documento.');
  const f=old?.fileId??fileId(current.driveUrl||current.fileUrl);
  if(!f&&status==='Aprovado')fail(400,'Solicite o reenvio: não há arquivo válido para analisar.');
  const actor={uid:u.uid,name:u.profile?.nome||u.name||u.email||'Master',role:u.role};
  const original=old||{id:jobId,studentId:id,type,status,reason,expected:b.expected,fileId:f,current,state:'pending',createdAt:new Date().toISOString(),actor};
  const attempt={id:attemptId,expiresAt:Date.now()+7*60*1000};
  tx.set(jobRef,{...original,attempt});
  if(!old)tx.update(ref,{['documentReviewLocks.'+type]:jobId,['documentos.'+type+'.analysisPending']:{status,reason}});
  return {...original,status,reason,actor:changed?actor:original.actor,attempt};
 });
 if(job.state==='done')return {ok:true,document:job.result};
 try {
 const student=(await ref.get()).data();access(u,student);const course=student.courseId?(await db.collection('courses').doc(student.courseId).get()).data():null,group=student.classId?(await db.collection('classes').doc(student.classId).get()).data():null;
 const payload=JSON.stringify({operationId:job.id,issuedAt:Date.now(),status:job.status,studentId:id,type,fileId:job.fileId,nomeAluno:student.fullname,matriculaAluno:student.code,courseId:student.courseId||'',nomeCurso:course?.name||'',classId:student.classId||'',nomeTurma:group?.name||'Sem turma definida',poloId:group?.poloId||student.poloId||'',nomePolo:student.poloName||group?.poloId||student.poloId||''});
 // Use ASCII in the signed envelope so Apps Script and Node hash the same bytes.
 const signedPayload=payload.replace(/[^\x00-\x7f]/g,char=>'\\u'+char.charCodeAt(0).toString(16).padStart(4,'0'));
 if(job.fileId)await confirmDriveReview({request,url,secret,payload:signedPayload,job});
 return await db.runTransaction(async tx=>{const [s,j]=await Promise.all([tx.get(ref),tx.get(jobRef)]);if(j.data()?.attempt?.id!==attemptId)fail(409,'A análise mudou. Atualize a tela.');const current=s.data()?.documentos?.[type];if(submissionSignature(current)!==job.expected)fail(409,'O documento mudou. Solicite a conferência do Master.');const review={status:job.status,motivo:job.reason,reviewedAt:new Date().toISOString(),reviewedBy:job.actor,submissionId:current.submissionId||'',fileName:current.fileName||'',url:job.status==='Aprovado'?current.driveUrl||current.fileUrl||'':''};const document={...current,status:job.status,motivoReprovacao:job.reason,reviewedAt:review.reviewedAt,reviewedBy:job.actor,analysisPending:null,driveState:!job.fileId?'not_stored':job.status==='Aprovado'?'approved':'trashed',driveUrl:job.status==='Aprovado'?current.driveUrl||current.fileUrl||'':'',fileUrl:'',reviewHistory:[...(current.reviewHistory||[]),review]};const locks={...(s.data().documentReviewLocks||{})};delete locks[type];tx.update(ref,{['documentos.'+type]:document,documentReviewLocks:locks});tx.set(jobRef,{...job,state:'done',attempt:null,result:document,completedAt:review.reviewedAt});return {ok:true,document};});
 } catch(error){
  await db.runTransaction(async tx=>{
   const saved=(await tx.get(jobRef)).data();
   if(saved?.attempt?.id===attemptId)tx.set(jobRef,{...saved,attempt:null});
  }).catch(()=>{});
  throw error;
 }
}
