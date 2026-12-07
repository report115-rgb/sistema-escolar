import {randomUUID} from 'node:crypto';
import {validId,password} from './security.mjs';
const collection='se7EjaPartners';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const clean=(v,n)=>typeof v==='string'?v.trim().slice(0,n):'';
export function partnerAccess(profile,now=Date.now()){
 if(!profile||profile.active!==true)return 'suspended';
 if(profile.state==='active')return 'active';
 if(profile.state==='trial'&&Number.isFinite(Date.parse(profile.trialEndsAt))&&Date.parse(profile.trialEndsAt)>now)return 'trial';
 return 'expired';
}
export async function partnerIdentity(db,user){
 const profile=(await db.collection(collection).doc(user.uid).get()).data();
 if(!profile)fail(403,'Parceiro não cadastrado.');
 return {...user,role:'parceiro',profile};
}
function view(id,p){return {id,name:p.name,email:p.email,state:partnerAccess(p),trialEndsAt:p.trialEndsAt||null,plan:p.plan||'',active:p.active===true};}
export async function partnerAction(db,auth,b,u){
 const action=b.action;
 if(action==='eja-partner-dashboard'){
  if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
  const p=(await db.collection(collection).doc(u.uid).get()).data(),profile=view(u.uid,p||{});
  if(!['trial','active'].includes(profile.state))return {profile,rows:[]};
  if(profile.state==='trial'){
   const rows=await db.collection(collection).doc(u.uid).collection('demoStudents').get();
   return {profile,rows:rows.docs.map(d=>({id:d.id,...d.data()}))};
  }
  const rows=await db.collection('students').where('partnerId','==',u.uid).limit(500).get();
  return {profile,rows:rows.docs.map(d=>{const s=d.data();return {id:d.id,name:s.fullname||'',courseId:s.courseId||'',status:s.status||'',enrollmentDate:s.enrollmentDate||''};})};
 }
 if(action==='eja-partner-demo-add'){
  if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
  const ref=db.collection(collection).doc(u.uid);
  const mode=b.mode;
  if(!['prova-unica','modular'].includes(mode))fail(400,'Modalidade inválida.');
  await db.runTransaction(async tx=>{
   const p=(await tx.get(ref)).data();
   if(partnerAccess(p)!=='trial')fail(403,'Simulação exclusiva do período de experiência.');
   const count=p.demoCount||0;if(count>=30)fail(409,'Limite de simulações atingido.');
   tx.create(ref.collection('demoStudents').doc(),{name:'Aluno demonstrativo '+(count+1),mode,status:'Simulação',enrollmentDate:new Date().toISOString().slice(0,10)});
   tx.update(ref,{demoCount:count+1});
  });return {ok:true};
 }
 if(u.role!=='master')fail(403,'Acesso exclusivo do Master.');
 if(action==='eja-partner-list'){
  const rows=await db.collection(collection).limit(500).get();return {rows:rows.docs.map(d=>view(d.id,d.data()))};
 }
 if(action==='eja-partner-create'){
  const name=clean(b.name,120),email=clean(b.email,200).toLowerCase(),days=Number(b.days);
  if(name.length<3||!/^\S+@\S+\.\S+$/.test(email)||!Number.isInteger(days)||days<1||days>90)fail(400,'Informe nome, e-mail e prazo entre 1 e 90 dias.');
  password(b.password);const uid='parceiro_'+randomUUID();
  await auth.createUser({uid,email,password:b.password,displayName:name});
  try{await db.collection(collection).doc(uid).create({name,email,active:true,state:'trial',trialEndsAt:new Date(Date.now()+days*86400000).toISOString(),createdAt:new Date().toISOString(),createdBy:u.uid});}
  catch(e){await auth.deleteUser(uid).catch(()=>{});throw e;}
  return {id:uid};
 }
 if(action==='eja-partner-state'){
  const ref=db.collection(collection).doc(validId(b.id));
  if(!['trial','active','suspended'].includes(b.state))fail(400,'Situação inválida.');
  const days=Number(b.days);
  if(b.state==='trial'&&(!Number.isInteger(days)||days<1||days>90))fail(400,'Prazo inválido.');
  await db.runTransaction(async tx=>{
   if(!(await tx.get(ref)).exists)fail(404,'Parceiro não encontrado.');
   tx.update(ref,{active:b.state!=='suspended',state:b.state,plan:clean(b.plan,80),trialEndsAt:b.state==='trial'?new Date(Date.now()+days*86400000).toISOString():null,updatedBy:u.uid,updatedAt:new Date().toISOString()});
  });return {ok:true};
 }
 fail(400,'Operação de parceiro inválida.');
}
export async function partnerReferral(db,tx,data,course){
 if(!data.partnerId)return null;
 if(!['prova-unica','modular'].includes(course.ejaMode)||course.nivel!=='Supletivo')fail(400,'Modalidade não disponível pelo parceiro.');
 const id=validId(data.partnerId);
 if(!id.startsWith('parceiro_'))fail(400,'Link inválido.');
 const p=(await tx.get(db.collection(collection).doc(id))).data();
 if(partnerAccess(p)!=='active')fail(403,'Parceiro indisponível para matrículas reais.');
 return {partnerId:id,enrollmentSource:'partner'};
}
