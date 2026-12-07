const collection='se7EjaPartnerMaintenance';
const zone='-03:00';
const fail=(status,message)=>{throw Object.assign(new Error(message),{status});};
const active=(item,now)=>item&&Date.parse(item.startsAt)<=now&&now<Date.parse(item.endsAt);
const publicWindow=({startsAt,endsAt,message})=>({startsAt,endsAt,message});

export async function partnerMaintenance(db,partnerId,reader=null,now=Date.now()){
 const ref=db.collection(collection);
 const refs=[ref.doc('all'),ref.doc(partnerId)];
 const [general,specific]=await Promise.all(refs.map(doc=>reader?reader.get(doc):doc.get()));
 const item=[general.data(),specific.data()].find(value=>active(value,now));
 return item?publicWindow(item):null;
}

export async function assertPartnerAvailable(db,partnerId,reader=null){
 const item=await partnerMaintenance(db,partnerId,reader);
 if(item)fail(503,item.message);
}

function parseTime(value){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))fail(400,'Informe uma data e hora válidas.');
 const ms=Date.parse(value+zone);
 if(!Number.isFinite(ms)||new Date(ms-10800000).toISOString().slice(0,16)!==value)fail(400,'Informe uma data e hora válidas.');
 return ms;
}

export async function maintenanceAction(db,b,u,now=Date.now()){
 if(b.action==='eja-partner-maintenance-status'){
  if(u.role!=='parceiro')fail(403,'Acesso exclusivo do parceiro.');
  return {maintenance:await partnerMaintenance(db,u.uid,null,now)};
 }
 if(u.role!=='master')fail(403,'Configuração exclusiva do Master.');
 const ref=db.collection(collection);
 if(b.action==='eja-partner-maintenance-list'){
  const rows=await ref.where('endsAt','>',new Date(now).toISOString()).get();
  return {rows:rows.docs.map(doc=>({scope:doc.id,...publicWindow(doc.data()),active:!!active(doc.data(),now)}))};
 }
 const scope=b.scope;
 if(scope!=='all'&&(typeof scope!=='string'||!/^parceiro_[A-Za-z0-9_-]{1,130}$/.test(scope)))fail(400,'Selecione um parceiro válido.');
 if(b.action==='eja-partner-maintenance-cancel'){
  await ref.doc(scope).set({endsAt:new Date(now).toISOString(),updatedBy:u.uid},{merge:true});
  return {ok:true};
 }
 if(b.action!=='eja-partner-maintenance-save')fail(400,'Operação inválida.');
 const start=b.immediate===true?now:parseTime(b.startsAt);
 const end=parseTime(b.endsAt);
 if(end<=now||end<=start||b.immediate!==true&&start<now)fail(400,'Informe um período futuro válido ou selecione início imediato.');
 const message=typeof b.message==='string'?b.message.trim():'';
 if(message.length>240)fail(400,'Use até 240 caracteres na mensagem.');
 await db.runTransaction(async tx=>{
  if(scope!=='all'&&!(await tx.get(db.collection('se7EjaPartners').doc(scope))).exists)fail(404,'Parceiro não encontrado.');
  tx.set(ref.doc(scope),{startsAt:new Date(start).toISOString(),endsAt:new Date(end).toISOString(),
   message:message||'O ambiente comercial está em manutenção programada. Tente novamente mais tarde.',updatedBy:u.uid});
 });
 return {ok:true};
}
