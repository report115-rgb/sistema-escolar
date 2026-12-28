(()=>{const node=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n;};
function button(text,fn){const b=node('button',text),label=b.firstChild;b.type='button';b.className='se7-exam-button';b.onclick=async()=>{if(b.disabled)return;b.disabled=true;const old=label.data;label.data='Aguarde…';try{await fn();}catch(e){alert(e.message);}finally{b.disabled=false;label.data=old;}};return b;}
function dialog(title){const d=node('dialog');d.className='se7-exam-dialog';d.style.overscrollBehavior='contain';d.append(node('h3',title),button('Fechar',()=>d.close()));d.addEventListener('close',()=>d.remove());document.body.append(d);d.showModal();return d;}
async function preview(id){const data=await SE7.api('materials-get',{id}),bytes=await SE7MaterialPDF.make(data),url=URL.createObjectURL(new Blob([bytes],{type:'application/pdf'})),d=dialog(data.version.title);d.append(node('p',data.version.subjectName+' • '+data.version.teacherName));const frame=node('iframe');frame.src=url;frame.style.cssText='width:100%;height:65vh;border:0;background:white';frame.title='Prévia em PDF da apostila';d.append(frame);d.addEventListener('close',()=>URL.revokeObjectURL(url));if(student)d.append(button('Ler conteúdo no aplicativo',()=>{const reader=node('section');reader.style.cssText='background:white;color:#102030;padding:18px;line-height:1.6';for(const b of data.content.blocks){if(b.type==='image'){const img=node('img');img.src='data:'+b.mime+';base64,'+b.base64;img.style.maxWidth='100%';reader.append(img);}else if(b.type==='table'){const table=node('table');for(const row of b.rows){const tr=node('tr');for(const cell of row){const td=node('td',cell);td.style.cssText='border:1px solid #aaa;padding:5px';tr.append(td);}table.append(tr);}reader.append(table);}else reader.append(node(b.type==='heading'?'h3':'p',b.text));}frame.hidden=true;d.append(reader);}));}
let studentList=null,studentChecked=0,studentLoading=null;
const emptyMaterials='Ainda não há apostilas cadastradas para sua turma. Aguarde.';
function studentNotice(title,message){const d=dialog(title),close=d.querySelector('button');close.textContent='×';close.setAttribute('aria-label','Fechar');close.style.cssText='position:absolute;right:10px;top:8px;font-size:22px;padding:2px 10px;margin:0';d.style.position='relative';d.style.paddingTop='40px';const text=node('p',message);text.setAttribute('role','status');d.append(text);return d;}
function materialFlag(){const holder=document.getElementById('se7-material-student-action');if(!holder)return;let badge=holder.querySelector('.se7-material-alert');const available=!!studentList?.length;if(available&&!badge){badge=node('span','!');badge.className='se7-material-alert';badge.setAttribute('aria-hidden','true');holder.append(badge);}else if(!available)badge?.remove();holder.querySelector('button')?.setAttribute('aria-label','Ver apostilas da minha turma'+(available?' — apostilas disponíveis':''));}
async function studentRefresh(force=false){if(studentLoading)return studentLoading;if(!force&&studentList&&Date.now()-studentChecked<300000){materialFlag();return studentList;}studentLoading=(async()=>{const r=await SE7.api('materials-list');if(!Array.isArray(r.materials))throw Error('Resposta de materiais inválida.');studentList=r.materials;studentChecked=Date.now();materialFlag();return studentList;})();try{return await studentLoading;}finally{studentLoading=null;}}
async function studentOpen(){let list;try{list=await studentRefresh(true);}catch{studentNotice('Materiais de estudo','Não foi possível consultar as apostilas agora. Tente novamente em instantes.');return;}if(!list.length){studentNotice('Materiais de estudo',emptyMaterials);return;}const d=studentNotice('Materiais de estudo','Apostilas disponíveis para sua turma:');for(const m of list){const c=node('section');c.className='se7-exam-card';c.append(node('strong',m.subjectName+' — '+m.title),node('p',m.teacherName),button('Ver apostila',async()=>{try{await preview(m.id);}catch{studentNotice('Materiais de estudo','Não foi possível abrir esta apostila agora. Tente novamente em instantes.');}}));d.append(c);}}
function studentMount(){
 const course=window.se7CalendarCourse;
 if(document.getElementById('se7-technical-notes')?.hidden===false ||
     (course?.ejaMode==='modular'&&course.modularDelivery!=='presencial')){
  document.getElementById('se7-student-materials')?.remove();
  return;
 }
 if(!course?.subjects?.length)return;
 let box=document.getElementById('se7-student-materials');
 if(!box){
  const anchor=document.getElementById('container-btn-carteirinha');
  if(!anchor)return;
  box=node('section');
  box.id='se7-student-materials';
  box.className='se7-exam-card';
  const holder=node('span');
  holder.id='se7-material-student-action';
  holder.style.cssText='display:inline-block;position:relative';
  const action=button('Ver apostilas da minha turma',studentOpen);
  const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');
  svg.setAttribute('class','se7-technical-only se7-outline-icon');
  svg.setAttribute('viewBox','0 0 24 24');
  svg.setAttribute('aria-hidden','true');
  svg.setAttribute('focusable','false');
  const glyph=document.createElementNS(svg.namespaceURI,'use');
  glyph.setAttribute('href','#se7-outline-book');
  svg.append(glyph);
  action.prepend(svg);
  holder.append(action);
  box.append(node('strong','Materiais de estudo'),holder);
  anchor.after(box);
  if(!document.getElementById('se7-material-alert-style')){
   const css=node('style');
   css.id='se7-material-alert-style';
   css.textContent='@keyframes se7-material-alert-pulse{0%,100%{background:#dc2626;box-shadow:0 0 4px #dc262680}50%{background:#ea580c;box-shadow:0 0 9px #fb923caa}}.se7-material-alert{position:absolute;top:-5px;right:-4px;display:flex;align-items:center;justify-content:center;width:19px;height:19px;border-radius:50%;border:2px solid white;color:white;font:800 13px/1 Arial,sans-serif;pointer-events:none;animation:se7-material-alert-pulse 1.8s ease-in-out infinite}@media(prefers-reduced-motion:reduce){.se7-material-alert{animation:none;background:#dc2626}}';
   document.head.append(css);
  }
 }
 const action=box.querySelector('button');
 if(!action.disabled)action.lastChild.data='Ver apostilas da minha turma';
 materialFlag();
 void studentRefresh().catch(()=>{});
}
window.SE7Materials={studentMount};})();
