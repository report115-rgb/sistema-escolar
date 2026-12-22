import {validId} from './security.mjs';

const fail=(status,message)=>{throw Object.assign(Error(message),{status});};
export const artworkBase64Limit=850000;

export async function consultantArtworkAction(db,b,u){
 if(!['master','consultor'].includes(u.role))fail(403,'Acesso restrito à divulgação da EJA.');
 const catalog=db.collection('se7EjaConsultantArtwork');
 const images=db.collection('se7EjaConsultantArtworkImages');
 if(b.action==='eja-consultant-artwork-list'){
  const rows=await (u.role==='master'?catalog:catalog.where('published','==',true)).get();
  return {rows:rows.docs.map(doc=>({id:doc.id,...doc.data()})).sort((a,b)=>a.createdAt.localeCompare(b.createdAt)||a.id.localeCompare(b.id))};
 }
 if(b.action==='eja-consultant-artwork-get'){
  const id=validId(b.id);
  const piece=await catalog.doc(id).get();
  if(!piece.exists||u.role!=='master'&&!piece.data().published)fail(404,'Peça indisponível.');
  const image=await images.doc(id).get();
  if(!image.exists)fail(404,'Imagem indisponível.');
  return image.data();
 }
 if(u.role!=='master')fail(403,'A publicação de peças é exclusiva do Master.');
 if(b.action==='eja-consultant-artwork-save'){
  const title=typeof b.title==='string'?b.title.trim():'';
  const image=b.image;
  if(!title||title.length>120||/[\x00-\x1f]/.test(title))fail(400,'Informe um título de até 120 caracteres.');
  if(typeof image!=='string'||image.length>artworkBase64Limit||!/^[A-Za-z0-9+/]+={0,2}$/.test(image)||image.length%4!==0)fail(400,'Imagem JPEG inválida ou muito grande.');
  const bytes=Buffer.from(image,'base64');
  if(bytes[0]!==255||bytes[1]!==216||bytes[2]!==255||bytes.at(-2)!==255||bytes.at(-1)!==217)fail(400,'Imagem JPEG inválida.');
  let carousel;
  if(b.carousel!==undefined){
   const id=validId(b.carousel?.id),position=b.carousel?.position;
   if(!Number.isInteger(position)||position<1||position>10)fail(400,'Posição do carrossel inválida.');
   carousel={id,position};
  }
  const ref=catalog.doc();
  await db.runTransaction(async tx=>{
   tx.create(ref,{title,published:true,createdAt:new Date().toISOString(),createdBy:u.uid,...(carousel?{carousel}:{})});
   tx.create(images.doc(ref.id),{image});
  });
  return {id:ref.id};
 }
 if(b.action==='eja-consultant-artwork-state'){
  const ref=catalog.doc(validId(b.id));
  if(typeof b.published!=='boolean')fail(400,'Situação inválida.');
  await db.runTransaction(async tx=>{
   if(!(await tx.get(ref)).exists)fail(404,'Peça não encontrada.');
   tx.update(ref,{published:b.published,updatedAt:new Date().toISOString(),updatedBy:u.uid});
  });
  return {ok:true};
 }
 fail(400,'Operação de divulgação inválida.');
}
