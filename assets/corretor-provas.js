(()=>{'use strict';const E=(tag,value)=>{const e=document.createElement(tag);if(value!==undefined)e.textContent=value;return e;};const input=type=>{const e=E('input');e.type=type;return e;};const button=(name,fn)=>{const b=E('button',name);b.type='button';b.onclick=async()=>{b.disabled=true;try{await fn();}catch(e){alert(e.message);}finally{b.disabled=false;}};return b;};const select=items=>{const e=E('select');for(const [v,t] of items)e.add(new Option(t,v));return e;};const label=(name,field)=>{const e=E('label');e.append(E('span',name),field);return e;};
let cameraStream=null,cameraTimer=null,cameraBusy=false,cameraRequest=0,lastCard='',lastCardAt=0;
function stopCamera(){cameraRequest++;if(cameraTimer){clearTimeout(cameraTimer);cameraTimer=null;}if(cameraStream){cameraStream.getTracks().forEach(t=>t.stop());cameraStream=null;}}
async function scan(){stopCamera();const d=document.getElementById('scanner');d.replaceChildren();const status=E('p','Preparando câmera…'),area=E('div'),video=E('video'),frame=E('div'),retry=button('Ativar câmera',()=>startCamera());video.autoplay=true;video.playsInline=true;video.muted=true;video.setAttribute('aria-label','Câmera para leitura do cartão-resposta');frame.className='camera-frame';frame.hidden=true;frame.append(video);status.className='scan-status';status.setAttribute('role','status');area.className='scan-result';d.append(frame,status,area,retry);retry.hidden=true;
let photo,start,corners;
const reset=()=>{photo=null;start=null;corners=null;area.replaceChildren();};
async function resume(){reset();status.textContent='Aponte a câmera para o próximo cartão-resposta.';if(cameraStream)queue();else await startCamera();}
async function analyze(){status.textContent='Lendo marcações…';const read=SE7OMR.read(photo.im,start.count,corners);stopCamera();frame.hidden=true;const request=cameraRequest;const preview=await SE7.api('exam-scan-preview',{qr:photo.qr.data,image:photo.image,answers:read.answers});if(request!==cameraRequest)return;area.replaceChildren(E('strong',preview.studentName),E('p',preview.title+' • '+preview.semester));const image=E('img');image.src=photo.image;image.className='se7-exam-preview';area.append(image);const review={};const annulled=preview.annulledQuestions||[];const ignored=new Set(annulled.map(q=>q.index));for(const q of annulled){const notice=E('p','Questão '+(q.index+1)+' anulada — '+q.subjectName+'. Os 5 pontos serão distribuídos entre as questões válidas.');notice.className='scan-status is-warning';area.append(notice);}const unclear=preview.answers.map((a,i)=>a.type==='unclear'&&!ignored.has(i)?i:-1).filter(i=>i>=0);for(const i of unclear){const box=E('section');box.className='se7-exam-card';box.append(E('strong','Conferir leitura da questão '+(i+1)));const pos=read.H(SE7OMR.layout.bubbles(start.count)[i][2]),canvas=E('canvas');canvas.width=400;canvas.height=90;canvas.getContext('2d').drawImage(photo.canvas,Math.max(0,pos[0]-150),Math.max(0,pos[1]-40),300,80,0,0,400,90);box.append(canvas);const choice=select([['','Selecione'],...['A','B','C','D','E'].map((a,j)=>['single:'+j,a]),['blank','Em branco'],['multiple','Duas ou mais alternativas'],['rasura','Rasura sem resposta única']]);choice.onchange=()=>{const [type,c]=choice.value.split(':');review[i]={type,choice:type==='single'?Number(c):null};};box.append(choice);area.append(box);}
const answers=E('p','Respostas: '+read.answers.map((a,i)=>(i+1)+': '+(ignored.has(i)?'ANULADA':a.type==='single'?'ABCDE'[a.choice]:a.type==='blank'?'—':a.type==='multiple'?'Múltipla':'Conferir')).join(' · '));area.append(answers);
const formatScores=scores=>Object.values(scores).map(x=>x.name+': '+Number(x.grade).toFixed(2)+' / 5 ('+x.correct+'/'+x.total+')').join(' • ');
area.append(E('p',preview.scores?formatScores(preview.scores):'Notas calculadas após a conferência'));
if(preview.existing){
 status.textContent='Cartão já corrigido. Para ajustar a atividade, abra Notas e Frequências no Matriz.';
 area.append(button('Ler próximo cartão',resume));
 return;
}
const activityPanel=E('fieldset');
activityPanel.className='scan-activities';
activityPanel.append(E('legend','Nota de atividades em sala'),E('p','Informe a nota de cada disciplina, de 0 a 5.'));
const activities=preview.activitySubjects.map(subject=>{
 const field=input('text');
 field.inputMode='decimal';
 field.value=subject.activity;
 activityPanel.append(label(subject.name,field));
 return {...subject,field};
});
area.append(activityPanel);
const replace=input('checkbox'),reason=input('text');
const replacement=E('div');
replacement.className='scan-replacement';
replacement.append(label('Confirmo substituir a nota anterior',replace),label('Motivo (obrigatório para substituição)',reason));
const replacesGrade=Boolean(preview.gradeWarning||preview.existing);
const readGrade=value=>value.trim().replace(',','.');
const changesActivity=()=>activities.some(({activity,field})=>readGrade(activity)!==''&&Number(readGrade(field.value))!==Number(readGrade(activity)));
const showReplacement=()=>{replacement.hidden=!replacesGrade&&!changesActivity();};
for(const {field} of activities)field.oninput=showReplacement;
showReplacement();
area.append(replacement);
const confirmGrade=button('Confirmar e registrar nota',async()=>{
 if(unclear.some(i=>!review[i]?.type))throw Error('Confira as leituras duvidosas.');
 const activityGrades=Object.fromEntries(activities.map(({id,name,field})=>{
  const value=readGrade(field.value);
  if(!/^\d+(?:\.\d{1,2})?$/.test(value)||Number(value)>5)throw Error('Informe uma nota de 0 a 5 para '+name+'.');
  return [id,Number(value)];
 }));
 if((replacesGrade||changesActivity())&&(!replace.checked||!reason.value.trim()))throw Error('Confirme a substituição e informe o motivo.');
 const result=await SE7.api('exam-scan-commit',{planId:preview.planId,review,activityGrades,replaceGrades:replace.checked,reason:reason.value});
 void window.SE7Email?.consume(result.jobs||[]);
 const summary=E('ul');
 summary.className='scan-grade-summary';
 const display=value=>Number(value).toLocaleString('pt-BR',{maximumFractionDigits:2});
 for(const [id,exam] of Object.entries(result.scores||preview.scores||{})){
  const activity=result.activityGrades?.[id]??activityGrades[id];
  const item=E('li');
  item.append(E('strong',exam.name),E('p','Atividade '+display(activity)+' + Prova '+display(exam.grade)+' = Nota final '+display(activity+exam.grade)));
  if(exam.annulled)item.append(E('p',exam.annulled+' questão anulada; '+exam.total+' válidas.'));summary.append(item);
 }
 area.replaceChildren(E('strong',preview.studentName),E('p','Correção registrada e notas lançadas.'),summary,button('Ler próximo cartão',resume));
 status.textContent='Correção concluída.';
 lastCard=photo.qr.data;
 lastCardAt=Date.now();
});
const discard=button('Descartar e ler novamente',resume);
const register=confirmGrade.onclick;
confirmGrade.onclick=async()=>{discard.disabled=true;try{await register();}finally{discard.disabled=false;}};
status.textContent=unclear.length||replacesGrade?'Confira as marcações ou as notas anteriores.':'Confira os dados do aluno antes de registrar a nota.';
area.append(confirmGrade,discard);}
async function capture(){if(cameraBusy||!cameraStream||document.hidden||home.hidden)return;cameraBusy=true;const request=cameraRequest;try{if(video.readyState<2)return;const canvas=E('canvas'),scale=Math.min(1,1600/Math.max(video.videoWidth,video.videoHeight));if(!Number.isFinite(scale)||scale<=0)return;canvas.width=Math.round(video.videoWidth*scale);canvas.height=Math.round(video.videoHeight*scale);canvas.getContext('2d').drawImage(video,0,0,canvas.width,canvas.height);const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/jpeg',.85));if(!blob)return;const candidate=await SE7OMR.photo(new File([blob],'cartao.jpg',{type:'image/jpeg'}));if(request!==cameraRequest)return;if(candidate.qr.data===lastCard&&Date.now()-lastCardAt<20000){status.textContent='Cartão já corrigido. Aponte para outro cartão.';return;}photo=candidate;start=await SE7.api('exam-scan-start',{qr:photo.qr.data});if(request!==cameraRequest)return;corners=SE7OMR.markers(photo.im,photo.qr).corners;await analyze();}catch(e){const m=String(e.message||e);if(/QR Code não foi lido|Foto muito pequena|Fotografe a folha inteira|Cantos ambíguos|foto está escura|foto cortou/i.test(m)){status.textContent='';}else{stopCamera();frame.hidden=true;status.classList.add('is-warning');status.textContent=/QR Code não corresponde/i.test(m)?'Use o QR Code do cartão-resposta, na última folha da prova.':m;area.replaceChildren(button('Tentar novamente',resume));return;}}finally{cameraBusy=false;if(cameraStream&&cameraTimer===null&&area.childElementCount===0)queue();}}
function queue(){if(cameraTimer||!cameraStream||home.hidden)return;cameraTimer=setTimeout(()=>{cameraTimer=null;void capture();},900);}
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
await startCamera();}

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
  await scan();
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