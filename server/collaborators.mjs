import {normalizeWeeklySchedule,admissionDate} from '../assets/se7-work-schedule-policy.js';
import {employmentPatch} from './collaborator-lifecycle.mjs';
import {remunerationChange,readSalarySetup,writeSalarySetup} from './collaborator-remuneration.mjs';
import {createHash} from 'node:crypto';
import {validId,validCPF} from './security.mjs';
import {isProfessor,isSecretary,canonicalRole,networkRole,singlePoloRole,employeeRoles,accessRoles,canLinkTeachingProfile} from '../assets/se7-collaborator-policy.js';
const fail=(s,m)=>{throw Object.assign(Error(m),{status:s});};
const clean=(v,max,required=false)=>{if(typeof v!=='string'||v.trim().length>max||required&&!v.trim()||/[<>\x00-\x1f]/.test(v))fail(400,'Confira os dados do colaborador.');return v.trim();};
function birthDate(value){
 if(value==='')return '';
 const day=typeof value==='string' && /^\d{4}-\d{2}-\d{2}$/.test(value) ? new Date(value+'T12:00:00Z') : null;
 if(!day || !Number.isFinite(+day) || day.toISOString().slice(0,10)!==value || value>new Date().toLocaleDateString('en-CA',{timeZone:'America/Sao_Paulo'}))
  fail(400,'Confira a data de nascimento do colaborador.');
 return value;
}
export async function saveCollaborator(db,b,u,{auth}={}){
 if(u.role!=='master')fail(403,'Cadastro de colaboradores exclusivo do Master.');const editing=!!b.id;if(!editing&&!/^[a-f0-9]{32}$/.test(b.requestId||''))fail(400,'Identificador de cadastro inválido.');const requestedLink=b.linkedCoordinatorId?validId(b.linkedCoordinatorId):'';
 if(editing&&requestedLink)fail(400,'O vínculo é definido ao criar o perfil docente.');
 const id=validId(b.id||(requestedLink?'docente_'+createHash('sha256').update(requestedLink).digest('hex'):b.requestId)),ref=db.collection('teachers').doc(id),old=await ref.get();if(editing&&!old.exists)fail(404,'Colaborador não encontrado.');
 if(old.data()?.deletedAt)fail(404,'Cadastro excluído.');
 if(old.data()?.mergedInto)fail(409,'Esta ficha foi unificada. Edite o cadastro mantido.');
 const sourceId=old.data()?.linkedCoordinatorId||requestedLink;
 const sourceRef=sourceId?db.collection('teachers').doc(sourceId):null;
 const source=sourceRef?(await sourceRef.get()).data():null;
 if(sourceRef&&(!source||!canLinkTeachingProfile(source)||!editing&&source.active===false))fail(409,'Selecione um coordenador técnico ou acadêmico com cadastro válido.');
 let cargo,roles;try{cargo=canonicalRole(b.cargo);roles=employeeRoles({cargo,roles:b.roles});}catch{fail(400,'Escolha um cargo válido.');}if(!roles.includes(cargo)||roles.length>8||roles.includes('Professor')&&roles.length>1)fail(400,'Docentes possuem cadastro próprio. Confira as funções selecionadas.');const teacher=roles.includes('Professor'),secretary=roles.includes('Secretaria'),technical=roles.includes('Coordenação técnica'),fullname=clean(source?.fullname??b.fullname,120,true),formation=clean(b.formation||'',200),council=teacher?clean(b.council||'',160):'',courseId=teacher||technical?validId(b.courseId):'';
 if(sourceRef&&!teacher)fail(400,'O cadastro vinculado à coordenação deve ser docente.');
 const nextTeacherRef=old.data()?.teachingProfileId?db.collection('teachers').doc(old.data().teachingProfileId):null;
 if(nextTeacherRef&&!canLinkTeachingProfile({cargo,roles}))fail(409,'Mantenha uma função de coordenação enquanto houver um perfil docente vinculado.');
 const rolePolos={},poloIds=[];for(const role of roles){const network=networkRole(role),single=singlePoloRole(role),ids=network?[]:[...new Set((b.rolePolos?.[role]||b.poloIds||[]).map(validId))];if(!network&&(!ids.length||ids.length>30||single&&ids.length!==1))fail(400,single?'Selecione exatamente um polo do colaborador.':'Selecione ao menos um polo do professor.');for(const p of ids){const d=await db.collection('polos').doc(p).get();if(!d.exists||d.data().active===false&&!(old.data()?.poloIds||[]).includes(p))fail(400,'Selecione um polo ativo.');}rolePolos[role]=ids;for(const p of ids)if(!poloIds.includes(p))poloIds.push(p);}
 const network=roles.some(networkRole);if((teacher||technical)&&!(await db.collection('courses').doc(courseId).get()).exists)fail(400,'Selecione o curso do professor ou coordenador técnico.');
 const previousKind=old.data()?.compensationHistory?.at(-1)?.kind;if(previousKind&&previousKind!==(teacher?'hourly':'salary'))fail(409,'Este cadastro possui remuneração de outro tipo. Confira as competências antes de mudar entre docente e colaborador.');const compensation=remunerationChange(b,old.data()||{},teacher,u);
 const cpf=String(sourceRef?'':b.cpf||'').replace(/\D/g,'');if(cpf&&!validCPF(cpf))fail(400,'Informe um CPF válido para o colaborador.');const personal={cpf,rg:clean(b.rg||'',40),contactEmail:clean(b.contactEmail||'',200),phone:clean(b.phone||'',30),cep:String(b.cep||'').replace(/\D/g,''),street:clean(b.street||'',200),number:clean(b.number||'',20),neighborhood:clean(b.neighborhood||'',120),city:clean(b.city||'',120),state:clean(b.state||'',2).toUpperCase()};if(sourceRef)for(const field of Object.keys(personal))if(field!=='contactEmail')personal[field]='';if(personal.contactEmail&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(personal.contactEmail)||personal.cep&&personal.cep.length!==8||personal.state&&!/^[A-Z]{2}$/.test(personal.state))fail(400,'Confira e-mail, CEP e estado do colaborador.');const cpfRef=cpf?db.collection('se7CollaboratorCpfIndex').doc(createHash('sha256').update(cpf).digest('hex')):null;const oldCpf=old.data()?.cpf,oldCpfRef=oldCpf&&oldCpf!==cpf?db.collection('se7CollaboratorCpfIndex').doc(createHash('sha256').update(oldCpf).digest('hex')):null;
 if((!editing||sourceRef)&&personal.contactEmail){const [existing,accounts]=await Promise.all([db.collection('teachers').limit(1001).get(),db.collection('se7Staff').where('email','==',personal.contactEmail.toLowerCase()).get()]);if(accounts.docs.some(d=>d.data().teacherId&&d.data().teacherId!==id))fail(409,'Já existe um acesso cadastrado com este e-mail. Edite a ficha vinculada.');if(existing.size>1000)fail(409,'Muitos cadastros para conferir.');if(existing.docs.some(d=>d.id!==id&&!d.data().mergedInto&&d.data().contactEmail?.trim().toLowerCase()===personal.contactEmail.toLowerCase()))fail(409,'Já existe um colaborador com este e-mail. Edite a ficha existente ou use Resolver duplicidade.');}
 const pin=editing?old.data().pin||clean(b.pin||'',40,true):clean(b.pin||'',40,true);if(!/^[A-Za-z0-9_-]+$/.test(pin))fail(400,'Matrícula do colaborador inválida.');
 const matches=await db.collection('teachers').where('pin','==',pin).get();if(matches.docs.some(d=>d.id!==id))fail(409,'Esta matrícula de colaborador já está em uso. Feche e abra o cadastro para gerar outra.');
 let horarios=null;if(secretary){horarios=b.horarios;for(const k of ['entrada1','saida1','entrada2','saida2'])if(!/^([01]\d|2[0-3]):[0-5]\d$/.test(horarios?.[k]||''))fail(400,'Informe os horários válidos da secretaria.');if(horarios.entrada1>=horarios.saida1||horarios.entrada2>=horarios.saida2||horarios.saida1>horarios.entrada2)fail(400,'Confira a ordem dos horários de entrada e saída.');horarios=Object.fromEntries(['entrada1','saida1','entrada2','saida2'].map(k=>[k,horarios[k]]));}
 const active=b.active!==false;const authChanges=[];let savedRecord;
 if(!sourceRef){
  if(Object.hasOwn(b,'birthDate'))personal.birthDate=birthDate(b.birthDate);
  if(Object.hasOwn(b,'complement'))personal.complement=clean(b.complement,120);
 }
 const employment={admissionDate:admissionDate(Object.hasOwn(b,'admissionDate')?b.admissionDate:old.data()?.admissionDate||''),...(Object.hasOwn(b,'weeklySchedule')?{weeklySchedule:normalizeWeeklySchedule(b.weeklySchedule)}:{})};
 const value={...personal,...employment,...(sourceRef?{linkedCoordinatorId:sourceId,linkRequestId:old.data()?.linkRequestId||b.requestId}:{}),active,...employmentPatch(old.data()||{},active),registrationIncomplete:false,fullname,cargo,roles,rolePolos,formation,council,courseId,pin,poloIds,poloId:poloIds[0]||'',scope:network?'network':'polos',horarios,updatedAt:new Date().toISOString(),updatedBy:u.uid};
 if(!sourceRef&&Object.hasOwn(b,'profilePhoto')){const p=b.profilePhoto;if(typeof p!=='string'||p.length>300000||!/^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(p))fail(400,'Foto inválida.');const bytes=Buffer.from(p.split(',')[1],'base64');if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255)fail(400,'Foto inválida.');value.profilePhoto=p;}
 const staff=await db.collection('se7Staff').where('teacherId','==',id).get(),pinRef=db.collection('se7CollaboratorPins').doc(pin);
 await db.runTransaction(async tx=>{authChanges.length=0;const salarySetup=await readSalarySetup(tx,db,id,compensation,old.data()||{});const [s,index,cpfIndex,oldCpfIndex,...accesses]=await Promise.all([tx.get(ref),tx.get(pinRef),cpfRef?tx.get(cpfRef):Promise.resolve(null),oldCpfRef?tx.get(oldCpfRef):Promise.resolve(null),...staff.docs.map(d=>tx.get(d.ref||db.collection('se7Staff').doc(d.id)))]);if(s.data()?.deletedAt)fail(409,'Cadastro excluído.');
 if(!editing&&s.exists){
  if(sourceRef&&(s.data().linkedCoordinatorId!==sourceId||s.data().linkRequestId!==b.requestId))fail(409,'Este coordenador já possui um cadastro docente. Abra a ficha em Docentes.');
  savedRecord=s.data();return;
 }
 const coordinator=sourceRef?(await tx.get(sourceRef)).data():null;
 const linkedTeacher=nextTeacherRef?(await tx.get(nextTeacherRef)).data():null;
 if(sourceRef&&(!coordinator||!canLinkTeachingProfile(coordinator)||!editing&&coordinator.active===false||coordinator.teachingProfileId&&coordinator.teachingProfileId!==id))fail(409,'O vínculo de coordenação mudou. Atualize e tente novamente.');
 if(s.data()?.teachingProfileId!==old.data()?.teachingProfileId)fail(409,'O vínculo docente mudou. Reabra o cadastro.');
 if(sourceRef)value.fullname=coordinator.fullname;
if(JSON.stringify(s.data()?.compensationHistory||[])!==JSON.stringify(old.data()?.compensationHistory||[]))fail(409,'A remuneração mudou. Reabra o cadastro.');if(cpfIndex?.exists&&cpfIndex.data().teacherId!==id)fail(409,'Este CPF já está cadastrado para outro colaborador.');if(s.data()?.cpf!==old.data()?.cpf)fail(409,'O cadastro mudou. Atualize antes de salvar.');if(index.exists&&index.data().teacherId!==id)fail(409,'Matrícula de colaborador já utilizada.');tx.set(ref,{...(s.data()||{}),...value,...(!s.exists?{createdAt:new Date().toISOString()}:{} )});const savedHistory=writeSalarySetup(tx,db,id,value,s.data()||{},compensation,salarySetup);savedRecord={...(s.data()||{}),...value,...(savedHistory?{compensationHistory:savedHistory}:{})};if(sourceRef&&!editing)tx.update(sourceRef,{teachingProfileId:id});
 if(linkedTeacher?.linkedCoordinatorId===id&&linkedTeacher.fullname!==fullname)tx.update(nextTeacherRef,{fullname});
 tx.set(pinRef,{teacherId:id});if(cpfRef)tx.set(cpfRef,{teacherId:id});if(oldCpfRef&&oldCpfIndex?.data()?.teacherId===id)tx.delete(oldCpfRef);for(let i=0;i<staff.docs.length;i++){const a=accesses[i].data();if(a){const uid=staff.docs[i].id;if(uid===u.uid||uid===process.env.SE7_MASTER_UID)fail(400,'O Master não pode ser desativado por este cadastro.');const authorized=a.accessAuthorized!==false,disabled=!active||!accessRoles(value).length||!['master',...accessRoles(value)].includes(a.perfil)||a.perfil==='secretaria'&&!network&&poloIds.length!==1||a.disabled&&!a.disabledByCollaborator,patch={disabled:!authorized||disabled,disabledByCollaborator:!active&&authorized};if(a.perfil==='professor'||a.perfil==='secretaria'&&!network)Object.assign(patch,{poloId:poloIds[0]||'',poloIds});tx.update(db.collection('se7Staff').doc(uid),patch);authChanges.push({uid,disabled:patch.disabled});}}});
 if(auth)for(const a of authChanges){await auth.updateUser(a.uid,{disabled:a.disabled});await auth.revokeRefreshTokens(a.uid);}
 return {ok:true,id,pin,collaborator:savedRecord};
}
