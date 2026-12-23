(()=>{'use strict';const E=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e;};const input=type=>{const e=E('input');e.type=type;return e;};const button=(name,fn)=>{const b=E('button',name);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){alert(e.message);}finally{b.disabled=false;}};return b;};const select=items=>{const e=E('select');for(const [v,t] of items)e.add(new Option(t,v));return e;};const label=(name,field)=>{const e=E('label');e.append(E('span',name),field);return e;};
let cameraStream=null,cameraTimer=null,cameraBusy=false,cameraRequest=0,lastCard='',lastCardAt=0;
function stopCamera(){cameraRequest++;if(cameraTimer){clearTimeout(cameraTimer);cameraTimer=null;}if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null;}}
async function scan(savedResultId){stopCamera();const d=document.getElementById('scanner');d.replaceChildren();const status=E('p','Preparando câmera…'),area=E('div'),video=E('video'),frame=E('div'),retry=button('Ativar câmera',()=>startCamera());video.autoplay=true;video.playsInline=true;video.muted=true;video.setAttribute('aria-label','Câmera para leitura do cartão-resposta');frame.className='camera-frame';frame.hidden=true;frame.append(video);status.className='scan-status';status.setAttribute('role','status');area.className='scan-result';d.append(frame,status,area,retry);retry.hidden=true;
let photo,start,corners,observer=null,captureCanvas=E('canvas');
const reset=()=>{observer?.disconnect();observer=null;photo=null;start=null;corners=null;area.replaceChildren();};
async function resume(){reset();status.textContent='Aponte a câmera para o próximo cartão-resposta.';if(cameraStream)queue();else await startCamera();}
function rowImage(read,index,count){
 const row=SE7OMR.layout.bubbles(count)[index],canvas=E('canvas');canvas.width=480;canvas.height=64;
 const src=photo.im;
 const render=()=>{const ctx=canvas.getContext('2d'),x0=row[0][0]-24,y0=row[0][1]-18,width=row[4][0]-row[0][0]+48,height=36;
 if(src&&ctx.createImageData&&read.H){
  const dest=ctx.createImageData(canvas.width,canvas.height);
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
   const p=read.H([x0+x*width/canvas.width,y0+y*height/canvas.height]),sx=Math.round(p[0]),sy=Math.round(p[1]),di=(y*canvas.width+x)*4;
   if(sx>=0&&sx<src.width&&sy>=0&&sy<src.height){const si=(sy*src.width+sx)*4;dest.data[di]=src.data[si];dest.data[di+1]=src.data[si+1];dest.data[di+2]=src.data[si+2];dest.data[di+3]=src.data[si+3];}else dest.data.fill(255,di,di+4);
  }
  ctx.putImageData(dest,0,0);
 }};
 if(typeof IntersectionObserver==='function'){if(!observer)observer=new IntersectionObserver(entries=>{for(const entry of entries)if(entry.isIntersecting){observer?.unobserve(entry.target);entry.target.renderCrop?.();delete entry.target.renderCrop;}},{rootMargin:'200px'});canvas.renderCrop=render;observer.observe(canvas);}else render();
 canvas.setAttribute('aria-label','Imagem das bolhas da questão '+(index+1));
 return canvas;
}
async function analyze(){
 status.textContent='Lendo marcações…';const read=SE7OMR.read(photo.im,start.count,corners);stopCamera();frame.hidden=true;
 status.textContent='Enviando cartão e preparando notas…';const request=cameraRequest,preview=await SE7.api('exam-scan-preview',{qr:photo.qr.data,image:photo.image,answers:read.answers});if(request!==cameraRequest)return;
 renderReview(preview,read);
}
function renderReview(preview,read={}){
 const saved=Boolean(savedResultId);
 area.replaceChildren(E('strong',preview.studentName),E('p',preview.title+' • '+preview.semester));
 const image=E('img');image.src=photo.image;image.className='se7-exam-preview';area.append(image);
 const review={},annulled=preview.annulledQuestions||[],ignored=new Set(annulled.map(q=>q.index)),revising=preview.existing&&preview.revisable;
 if(preview.existing&&!revising){status.textContent='Cartão já corrigido ou vinculado a outra versão. Solicite análise ao Master.';area.append(button('Ler próximo cartão',resume));return;}
 if(revising){const notice=E('p',saved?'Confira as marcações pela foto salva. As alterações da nota ficam no histórico de revisão.':'REVISÃO DE PROVA JÁ REGISTRADA — confira o cartão físico. A nota anterior e a nova leitura serão auditadas. As notas de atividade serão mantidas.');notice.className='scan-status is-warning';area.append(notice);}
 for(const q of annulled){const notice=E('p','Questão '+(q.index+1)+' anulada — '+q.subjectName+'. Os 5 pontos serão distribuídos entre as questões válidas.');notice.className='scan-status is-warning';area.append(notice);}
 const describe=a=>a?.type==='single'?'ABCDE'[a.choice]:a?.type==='blank'?'Em branco':a?.type==='multiple'?'Múltipla':a?.type==='rasura'?'Rasura':'Conferir';
 const key=a=>a?.type==='single'?'single:'+a.choice:a?.type||'';
 const mandatory=preview.answers.flatMap((a,i)=>!ignored.has(i)&&(saved?a.type==='unclear':a.type!=='single')?[i]:[]);
 const summaryText=E('p'),scoreText=E('p'),progress=E('p');progress.setAttribute('role','status');
 const formatScores=scores=>Object.values(scores).map(x=>x.name+': '+Number(x.grade).toFixed(2)+' / 5 ('+x.correct+'/'+x.total+')').join(' • ');
 const confirmRead=input('checkbox');
 function update(){
  const pending=mandatory.filter(i=>!review[i]).length;
  progress.textContent=pending?pending+' marcação(ões) precisam de conferência obrigatória.':'Todas as marcações problemáticas foram conferidas. Confira também as demais.';
  summaryText.textContent='Respostas: '+preview.answers.map((a,i)=>(i+1)+': '+(ignored.has(i)?'ANULADA':describe(review[i]||a))).join(' · ');
  confirmRead.checked=false;
  scoreText.textContent='Recalcule a prévia para conferir as notas.';
 }
 const panel=E('section');panel.className='scan-review-panel';
 panel.append(E('h3','Conferência do cartão-resposta'),E('p',saved?'Compare com a foto salva. Confirme as marcações problemáticas e altere as alternativas conforme o cartão.':'Compare com o cartão físico. Em branco, múltipla e leitura duvidosa exigem escolha explícita. Altere qualquer resposta que não corresponda à marcação do aluno.'),progress);
 const clear=E('details'),clearList=E('div');clear.open=saved;clear.append(E('summary','Conferir / editar respostas reconhecidas'),clearList);
 const options=[['','Selecione a marcação real'],...['A','B','C','D','E'].map((a,j)=>['single:'+j,a]),['blank','Em branco'],['multiple','Duas ou mais alternativas'],['rasura','Rasura sem resposta única']];
 for(let i=0;i<preview.answers.length;i++){
  if(ignored.has(i))continue;
  const a=preview.answers[i],needs=mandatory.includes(i),box=E('section');box.className='se7-exam-card scan-answer-row';
  box.append(E('strong','Questão '+(i+1)+' — '+(preview.subjects?.[i]||'')+' · '+(saved?'registro atual: ':'leitura: ')+describe(a)));
  if(revising&&!saved)box.append(E('small','Registro anterior: '+describe(preview.priorAnswers?.[i])));
  if(read.H&&photo.im)box.append(rowImage(read,i,start.count));
  const field=select(needs?options:options.slice(1));field.setAttribute('aria-label','Marcação real da questão '+(i+1));
  field.value=needs?'':key(a);
  field.onchange=()=>{if(!field.value){delete review[i];}else{const [type,value]=field.value.split(':');review[i]={type,choice:type==='single'?Number(value):null};}update();};
  box.append(field);(needs?panel:clearList).append(box);
 }
 if(clearList.childElementCount)panel.append(clear);
 area.append(panel,summaryText);
 if(revising)area.append(E('p','Notas anteriores: '+formatScores(preview.priorScores||{})));
 area.append(scoreText);
 update();
 if(!mandatory.length&&preview.scores)scoreText.textContent='Prévia automática: '+formatScores(preview.scores);
 const assertComplete=()=>{if(mandatory.some(i=>!review[i]))throw Error('Confira todas as marcações em branco, múltiplas ou duvidosas.');};
 area.append(button('Recalcular prévia das notas',async()=>{assertComplete();const result=await SE7.api('exam-scan-review',{planId:preview.planId,review,confirmRead:true});scoreText.textContent='Prévia conferida: '+formatScores(result.scores);}));
 const activityPanel=E('fieldset');activityPanel.className='scan-activities';
 activityPanel.append(E('legend','Nota de atividades em sala'),E('p',revising?'As notas de atividade já registradas serão preservadas.':'Informe a nota de cada disciplina, de 0 a 5.'));
 const activities=preview.activitySubjects.map(subject=>{const field=input('text');field.inputMode='decimal';field.value=subject.activity;field.disabled=Boolean(revising);activityPanel.append(label(subject.name,field));return {...subject,field};});
 area.append(activityPanel);
 const replace=input('checkbox'),reason=input('text'),replacement=E('div');replacement.className='scan-replacement';
 replacement.append(label(revising?'Confirmo a revisão da correção anterior':'Confirmo substituir a nota anterior',replace),label('Motivo (obrigatório para revisão/substituição)',reason));
 const replacesGrade=Boolean(preview.gradeWarning||revising),readGrade=value=>value.trim().replace(',','.');
 const changesActivity=()=>!revising&&activities.some(({activity,field})=>readGrade(activity)!==''&&Number(readGrade(field.value))!==Number(readGrade(activity)));
 const showReplacement=()=>{replacement.hidden=!replacesGrade&&!changesActivity();};
 for(const {field} of activities)field.oninput=showReplacement;showReplacement();area.append(replacement,label(saved?'Conferi a foto salva e confirmo as marcações acima.':'Conferi o cartão físico e confirmo que as marcações acima correspondem às respostas do aluno.',confirmRead));
 const confirmGrade=button(revising?'Confirmar revisão e atualizar nota':'Confirmar e registrar nota',async()=>{
  assertComplete();if(!confirmRead.checked)throw Error(saved?'Confirme a conferência da foto antes de registrar.':'Confirme a conferência do cartão físico antes de registrar.');
  const activityGrades=revising?{}:Object.fromEntries(activities.map(({id,name,field})=>{const value=readGrade(field.value);if(!/^\d+(?:\.\d{1,2})?$/.test(value)||Number(value)>5)throw Error('Informe uma nota de 0 a 5 para '+name+'.');return [id,Number(value)];}));
  if((replacesGrade||changesActivity())&&(!replace.checked||!reason.value.trim()))throw Error('Confirme a substituição e informe o motivo.');
  status.textContent='Registrando notas e cartão-resposta…';const result=await SE7.api('exam-scan-commit',{planId:preview.planId,review,confirmRead:true,reviseExisting:Boolean(revising),activityGrades,replaceGrades:replace.checked,reason:reason.value});
  void window.SE7Email?.consume(result.jobs||[]);
  const summary=E('ul');summary.className='scan-grade-summary';const display=value=>Number(value).toLocaleString('pt-BR',{maximumFractionDigits:2});
  for(const [id,exam] of Object.entries(result.scores||{})){
   const activity=result.activityGrades?.[id]??activityGrades[id],item=E('li');
   item.append(E('strong',exam.name),E('p',activity==null?'Prova '+display(exam.grade)+' • atividade não lançada':'Atividade '+display(activity)+' + Prova '+display(exam.grade)+' = Nota final '+display(activity+exam.grade)));
   if(exam.annulled)item.append(E('p',exam.annulled+' questão anulada; '+exam.total+' válidas.'));summary.append(item);
  }
  area.replaceChildren(E('strong',preview.studentName),E('p',revising?'Revisão registrada e notas atualizadas.':'Correção registrada e notas lançadas.'),summary,saved?button('Voltar ao Matriz',()=>logout.onclick()):button('Ler próximo cartão',resume));status.textContent='Correção concluída.';if(photo.qr){lastCard=photo.qr.data;lastCardAt=Date.now();}
 });
 const discard=button(saved?'Voltar ao Matriz':'Descartar e ler novamente',saved?()=>logout.onclick():resume),register=confirmGrade.onclick;
 confirmGrade.onclick=async()=>{discard.disabled=true;try{await register();}finally{discard.disabled=false;}};
 status.textContent=saved?'Confira a foto salva antes de registrar a revisão.':'Confira o cartão físico antes de registrar a nota.';area.append(confirmGrade,discard);
}
async function capture(){if(cameraBusy||!cameraStream||document.hidden||home.hidden)return;cameraBusy=true;const request=cameraRequest;try{if(video.readyState<2)return;const canvas=captureCanvas,scale=Math.min(1,1600/Math.max(video.videoWidth,video.videoHeight));if(!Number.isFinite(scale)||scale<=0)return;
 const w=Math.round(video.videoWidth*scale),h=Math.round(video.videoHeight*scale);if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}canvas.getContext('2d',{willReadFrequently:true}).drawImage(video,0,0,w,h);
 const candidate=SE7OMR.frame(canvas);if(request!==cameraRequest)return;
 if(candidate.qr.data===lastCard&&Date.now()-lastCardAt<20000){status.textContent='Cartão já corrigido. Aponte para outro cartão.';return;}
 corners=SE7OMR.markers(candidate.im,candidate.qr).corners;
 status.textContent='Cartão identificado. Consultando avaliação…';
 photo=candidate;start=await SE7.api('exam-scan-start',{qr:photo.qr.data,geometryOnly:true});if(request!==cameraRequest)return;
 photo.image=SE7OMR.encode(canvas);await analyze();}catch(e){const m=String(e.message||e);if(/QR Code não foi lido|Foto muito pequena|Fotografe a folha inteira|Cantos ambíguos|foto está escura|foto cortou/i.test(m)){status.textContent=m;}else{stopCamera();frame.hidden=true;status.classList.add('is-warning');status.textContent=/QR Code não corresponde/i.test(m)?'Use o QR Code do cartão-resposta, na última folha da prova.':m;area.replaceChildren(button('Tentar novamente',resume));return;}}finally{cameraBusy=false;if(cameraStream&&cameraTimer===null&&area.childElementCount===0)queue();}}
function queue(){if(cameraTimer||!cameraStream||home.hidden)return;cameraTimer=setTimeout(()=>{cameraTimer=null;void capture();},450);}
async function startCamera(){
 stopCamera();
 const request=cameraRequest;
 frame.hidden=true;
 status.classList.remove('is-warning');
 retry.hidden=true;
 status.textContent='Solicitando acesso à câmera…';
 try{
  if(!navigator.mediaDevices?.getUserMedia)throw Error('Câmera indisponível. Abra o aplicativo no navegador seguro do celular.');
  const stream=await navigator.mediaDevices.getUserMedia({audio:false,video:{facingMode:{ideal:'environment'},width:{ideal:1920},height:{ideal:1080}}});
  if(request!==cameraRequest){stream.getTracks().forEach(track=>track.stop());return;}
  cameraStream=stream;
  video.srcObject=stream;
  await video.play();
  if(request!==cameraRequest)return;
  frame.hidden=false;
  status.textContent='Aponte a câmera para o cartão-resposta.';
  queue();
 }catch(e){
  if(request!==cameraRequest)return;
  stopCamera();
  status.classList.add('is-warning');
  status.textContent='Não foi possível abrir a câmera: '+e.message;
  retry.hidden=false;
 }
}
if(savedResultId){
 status.textContent='Carregando o cartão salvo…';
 try{
  const request=cameraRequest;
  const preview=await SE7.api('exam-scan-saved',{id:savedResultId});
  if(request!==cameraRequest)return;
  photo={image:preview.image};
  renderReview(preview);
 }catch(error){
  status.textContent=error.message;
  area.replaceChildren(button('Voltar ao Matriz',()=>logout.onclick()));
 }
}else await startCamera();}

const login=document.getElementById('login'),home=document.getElementById('home'),msg=document.getElementById('message'),logout=document.getElementById('logout');
const auth=firebase.auth();
document.getElementById('login-form').onsubmit=async ev=>{
 ev.preventDefault();
 const submit=ev.currentTarget.querySelector('button[type="submit"]');
 if(submit)submit.disabled=true;
 msg.textContent='Autenticando…';
 try{
  await auth.setPersistence(firebase.auth.Auth.Persistence.LOCAL);
  await auth.signInWithEmailAndPassword(document.getElementById('email').value,document.getElementById('password').value);
 }catch(e){msg.textContent=e.message;}
 finally{if(submit)submit.disabled=false;}
};
logout.onclick=async()=>{
 stopCamera();
 const key='se7-corrector-matriz-return';
 const state=JSON.parse(sessionStorage.getItem(key)||'null');
 if(new URLSearchParams(location.search).get('origem')!=='matriz'||!state){
  await auth.signOut();
  return;
 }
 logout.disabled=true;
 const status=E('p','Saindo do corretor de prova e retornando ao sistema Matriz.');
 status.className='scan-status';
 status.setAttribute('role','status');
 document.getElementById('scanner').replaceChildren(status);
 sessionStorage.setItem(key,JSON.stringify({...state,returning:true}));
 setTimeout(()=>{
  const previous=new URL(document.referrer||location.origin);
  if(history.length>1&&previous.origin===location.origin&&previous.pathname===state.path){
   history.back();
  }else{
   const path=['/','/index.html','/matriz-se7-index.html'].includes(state.path)?state.path:'/matriz-se7-index.html';
   location.replace(path);
  }
 },800);
};
auth.onAuthStateChanged(async user=>{
 if(!user){stopCamera();home.hidden=true;login.hidden=false;logout.hidden=true;return;}
 try{
  const d=await SE7.api('session');
  if(auth.currentUser?.uid!==user.uid)return;
  if(!['secretaria','master','professor'].includes(d.role))throw Error('Acesso permitido a Master, Secretaria e professores.');
  login.hidden=true;home.hidden=false;logout.hidden=false;
  document.getElementById('operator').textContent=d.profile?.nome||d.profile?.fullname||user.email||'Colaborador';
  msg.textContent='';
  const fromMatriz=new URLSearchParams(location.search).get('origem')==='matriz';
  const navigation=fromMatriz?JSON.parse(sessionStorage.getItem('se7-corrector-matriz-return')||'null'):null;
  await scan(navigation?.resultId);
 }catch(e){
  if(auth.currentUser?.uid!==user.uid)return;
  await auth.signOut();
  msg.textContent=e.message;
 }
});
if('serviceWorker' in navigator){
 const workers=navigator.serviceWorker;
 workers.register('/corretor-provas-sw.js',{scope:'/corretor-provas.html'}).then(async()=>{
  const previous=await workers.getRegistration('/');
  if(previous?.scope===new URL('/',location.origin).href &&
     [previous.active,previous.waiting,previous.installing].some(worker=>
      worker?.scriptURL===new URL('/corretor-provas-sw.js',location.origin).href)){
   await previous.unregister();
  }
 }).catch(()=>{});
}
})();