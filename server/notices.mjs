import {conditionalAudience,hasOverdue,hasDocumentPending} from './notice-eligibility.mjs';
import {randomBytes} from 'node:crypto';
import {validId} from './security.mjs';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const staff=u=>{if(u.role!=='master')fail(403,'Avisos restritos ao master.');};
const text=(v,max)=>{if(typeof v!=='string'||v.length>max)fail(400,'Texto do aviso inválido.');return v.trim();};
const date=v=>{if(!v)return '';if(typeof v!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(v)||(!Number.isFinite(Date.parse(v+'T12:00Z'))||new Date(v+'T12:00Z').toISOString().slice(0,10)!==v))fail(400,'Data do aviso inválida.');return v;};
export function courseAudience(c={}){const name=String(c.name||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();return c.nivel==='Supletivo'||c.sigla==='EJA'||c.modality==='eja'||c.type==='eja'||/eja|supletivo|educacao de jovens/.test(name)?'eja':'tecnico';}
export function visible(n,s,c,today,conditions={}){return n.active===true&&(!n.start||n.start<=today)&&(!n.end||n.end>=today)&&((n.audience==='financial_overdue'&&conditions.financialOverdue===true)||(n.audience==='documents_pending'&&conditions.documentsPending===true)||(n.audience==='todos')||(n.audience===courseAudience(c))||(n.audience==='curso'&&n.courseId===s.courseId)||(n.audience==='turma'&&n.classId===s.classId));}
const metadataFields=['title','description','audience','courseId','classId','start','end','repeat','action','active','revision','updatedAt','hasImage'];
const meta=(id,n)=>({id,title:n.title,description:n.description,audience:n.audience,courseId:n.courseId,classId:n.classId,start:n.start,end:n.end,repeat:n.repeat,action:n.action,active:n.active,revision:n.revision,updatedAt:n.updatedAt,hasImage:n.hasImage===true||!!n.image});
export async function catalog(db,u){staff(u);const [a,b,n]=await Promise.all([db.collection('courses').get(),db.collection('classes').get(),db.collection('se7Notices').select(...metadataFields).limit(201).get()]);return {courses:a.docs.map(d=>({id:d.id,name:d.data().name||'Curso'})),classes:b.docs.map(d=>({id:d.id,name:d.data().name||'Turma',courseId:d.data().courseId||''})),notices:n.docs.map(d=>meta(d.id,d.data())).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt))};}
export async function getNotice(db,id,u){staff(u);const d=await db.collection('se7Notices').doc(validId(id)).get();if(!d.exists)fail(404,'Aviso não encontrado.');return {notice:{id:d.id,...d.data()}};}
export async function save(db,b,u){staff(u);const n={...(b.notice||{})};if(conditionalAudience(n.audience))Object.assign(n,{title:n.audience==='financial_overdue'?'Pendência financeira':'Pendência documental',description:'',start:'',end:'',repeat:'acesso',action:''});const id=b.id?validId(b.id):randomBytes(16).toString('hex'),ref=db.collection('se7Notices').doc(id);
 const title=text(n.title,120),description=text(n.description||'',1500);if(!title)fail(400,'Informe o título do aviso.');if(!['todos','tecnico','eja','curso','turma','financial_overdue','documents_pending'].includes(n.audience))fail(400,'Escolha o público.');
 const start=date(n.start),end=date(n.end);if(start&&end&&end<start)fail(400,'A data final deve ser posterior à inicial.');if(!['acesso','leitura'].includes(n.repeat)||!['','documentos','financeiro','calendario'].includes(n.action||''))fail(400,'Opção do aviso inválida.');
 const courseId=n.audience==='curso'?validId(n.courseId):'',classId=n.audience==='turma'?validId(n.classId):'';if(courseId&&!(await db.collection('courses').doc(courseId).get()).exists||classId&&!(await db.collection('classes').doc(classId).get()).exists)fail(400,'Curso ou turma não encontrado.');
 let image=n.image;if(image!==undefined&&image!==null&&(typeof image!=='string'||image.length>650000||!/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(image)))fail(400,'Use uma imagem JPG, PNG ou WebP de até 450 KB após o ajuste.');
 await db.runTransaction(async tx=>{const d=await tx.get(ref);if(b.id&&!d.exists)fail(404,'Aviso não encontrado.');if(d.exists&&b.revision!==d.data().revision)fail(409,'Este aviso foi alterado. Reabra antes de salvar.');if(!d.exists){const all=await tx.get(db.collection('se7Notices').limit(201));if(all.size>=200)fail(409,'Limite de 200 avisos. Exclua os antigos antes de cadastrar outro.');}image=image===undefined?(d.data()?.image||''):(image||'');if(conditionalAudience(n.audience)&&!image)fail(400,'Adicione a imagem do aviso de pendência.');if(!image&&!description)fail(400,'Adicione uma imagem ou escreva a mensagem.');tx.set(ref,{title,description,audience:n.audience,courseId,classId,start,end,repeat:n.repeat,action:n.action||'',active:n.active===true,image,hasImage:!!image,revision:randomBytes(12).toString('hex'),updatedAt:new Date().toISOString(),actorUid:u.uid});});return {ok:true,id};
}
export async function remove(db,b,u){staff(u);const ref=db.collection('se7Notices').doc(validId(b.id));await db.runTransaction(async tx=>{const d=await tx.get(ref);if(!d.exists)return;if(d.data().revision!==b.revision)fail(409,'Aviso alterado. Atualize a lista.');tx.delete(ref);});return {ok:true};}

async function conditionsFor(db,s,id,c,today,audiences){const result={documentsPending:audiences.has('documents_pending')&&hasDocumentPending(s,c),financialOverdue:false};if(audiences.has('financial_overdue')){const rows=await Promise.all([db.collection('financeLogs').where('studentId','==',id).get(),db.collection('financeLogs').where('alunoId','==',id).get()]);const unique=new Map(rows.flatMap(r=>r.docs).map(d=>[d.id,d.data()]));result.financialOverdue=hasOverdue([...unique.values()],today);}return result;}
const priority=n=>n.audience==='financial_overdue'?0:n.audience==='documents_pending'?1:2;
export async function feed(db,u){
 if(u.role!=='aluno')fail(403,'Acesso restrito ao aluno.');
 if(u.student.portalMustChangePassword)fail(403,'Altere sua senha antes de acessar os avisos.');
 const student=u.student,today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Fortaleza'});
 const list=await db.collection('se7Notices').where('active','==',true).select(...metadataFields).limit(200).get();
 const current=list.docs.filter(doc=>{
  const notice=doc.data();
  return (!notice.start||notice.start<=today)&&(!notice.end||notice.end>=today)&&
   (notice.audience!=='curso'||notice.courseId===student.courseId)&&
   (notice.audience!=='turma'||notice.classId===student.classId);
 });
 if(!current.length)return {notices:[]};
 const audiences=new Set(current.map(doc=>doc.data().audience));
 const needsCourse=audiences.has('tecnico')||audiences.has('eja')||audiences.has('documents_pending');
 const course=needsCourse&&student.courseId?(await db.collection('courses').doc(validId(student.courseId)).get()).data():{};
 const conditions=await conditionsFor(db,student,u.studentId,course,today,audiences);
 const candidates=current.filter(doc=>visible(doc.data(),student,course,today,conditions));
 let seen=new Map();
 if(candidates.some(doc=>!conditionalAudience(doc.data().audience))){
  const reads=await db.collection('students').doc(u.studentId).collection('se7NoticeReads').get();
  seen=new Map(reads.docs.map(doc=>[doc.id,doc.data().revision]));
 }
 const rows=candidates.map(doc=>{
  const notice=doc.data();
  return {...meta(doc.id,notice),read:!conditionalAudience(notice.audience)&&seen.get(doc.id)===notice.revision};
 }).sort((a,b)=>priority(a)-priority(b)||String(b.updatedAt||'').localeCompare(String(a.updatedAt||'')));
 const conditionalSeen=new Set();
 return {notices:rows.filter(notice=>{
  if(!conditionalAudience(notice.audience))return true;
  if(conditionalSeen.has(notice.audience))return false;
  conditionalSeen.add(notice.audience);
  return true;
 })};
}
export async function studentNotice(db,b,u,mark=false){if(u.role!=='aluno'||u.student.portalMustChangePassword)fail(403,'Acesso restrito ao aluno.');const d=await db.collection('se7Notices').doc(validId(b.id)).get(),c=u.student.courseId?(await db.collection('courses').doc(validId(u.student.courseId)).get()).data():{};if(!d.exists)fail(404,'Aviso indisponível para este aluno.');const today=new Date().toLocaleDateString('en-CA',{timeZone:'America/Fortaleza'}),conditions=await conditionsFor(db,u.student,u.studentId,c,today,new Set([d.data().audience]));if(!visible(d.data(),u.student,c,today,conditions))fail(404,'Aviso indisponível para este aluno.');if(mark){if(b.revision!==d.data().revision)fail(409,'O aviso foi atualizado. Abra novamente.');if(!conditionalAudience(d.data().audience))await db.collection('students').doc(u.studentId).collection('se7NoticeReads').doc(d.id).set({revision:b.revision,readAt:new Date().toISOString()});return {ok:true};}return {notice:{...meta(d.id,d.data()),image:d.data().image||''}};}
