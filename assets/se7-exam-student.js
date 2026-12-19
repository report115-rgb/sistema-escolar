(()=>{let results=[],expiryTimer,lastFetch=0,inFlight=null,owner='';const node=(tag,t)=>{const n=document.createElement(tag);if(t!==undefined)n.textContent=t;return n;};const correctionTime=new Intl.DateTimeFormat('pt-BR',{
 timeZone:'America/Fortaleza',dateStyle:'short',timeStyle:'short'
});
const gradeFormat=new Intl.NumberFormat('pt-BR',{maximumFractionDigits:2});

function cardViewer(source){
 const section=node('section');
 section.className='se7-result-photo';
 const heading=node('h4','Cartão-resposta corrigido');
 section.append(heading);
 if(!source){
  section.append(node('p','Foto indisponível para esta avaliação.'));
  return section;
 }
 const controls=node('div');
 controls.className='se7-result-zoom';
 const viewport=node('div');
 viewport.className='se7-result-viewport';
 viewport.tabIndex=0;
 viewport.setAttribute('role','region');
 viewport.setAttribute('aria-label','Foto do cartão-resposta');
 const image=node('img');
 image.src=source;
 image.alt='Foto do meu cartão-resposta corrigido';
 const percent=node('output','100%');
 percent.setAttribute('aria-live','polite');
 const minus=node('button','−'),fit=node('button','Ajustar'),plus=node('button','+');
 minus.setAttribute('aria-label','Diminuir zoom');
 plus.setAttribute('aria-label','Aumentar zoom');
 let zoom=100;
 function updateZoom(value){
  const centerX=(viewport.scrollLeft+viewport.clientWidth/2)/zoom;
  const centerY=(viewport.scrollTop+viewport.clientHeight/2)/zoom;
  zoom=value;
  image.style.width=zoom+'%';
  percent.textContent=zoom+'%';
  minus.disabled=zoom===100;
  fit.disabled=zoom===100;
  plus.disabled=zoom===300;
  viewport.scrollLeft=zoom===100?0:centerX*zoom-viewport.clientWidth/2;
  viewport.scrollTop=zoom===100?0:centerY*zoom-viewport.clientHeight/2;
 }
 minus.onclick=()=>updateZoom(Math.max(100,zoom-25));
 plus.onclick=()=>updateZoom(Math.min(300,zoom+25));
 fit.onclick=()=>updateZoom(100);
 controls.append(minus,percent,plus,fit);
 viewport.append(image);
 section.append(controls,viewport);
 updateZoom(100);
 return section;
}

async function open(id,key=false){
 try{
  const {result,image,questions}=await SE7.api('exam-result',{id});
  const dialog=node('dialog');
  dialog.className='se7-exam-dialog se7-result-dialog';
  if(key)dialog.dataset.examKey='true';
  const header=node('header');
  const title=node('h3',[result.title,result.semester].filter(Boolean).join(' — '));
  title.id='se7-result-title';
  dialog.setAttribute('aria-labelledby',title.id);
  const close=node('button','Fechar');
  close.onclick=()=>dialog.close();
  header.append(title,close);
  const body=node('div');
  body.className='se7-result-body';
  const metadata=node('dl');
  metadata.className='se7-result-metadata';
  const examDate=/^\d{4}-\d{2}-\d{2}$/.test(result.eventDate||'')?result.eventDate.split('-').reverse().join('/'):'';
  const corrected=new Date(result.correctedAt||'');
  for(const [label,value] of [
   ['Docente responsável',result.teacherName],
   ['Data da prova',examDate],
   ['Correção registrada em',Number.isFinite(corrected.getTime())?correctionTime.format(corrected):'']
  ]){
   const field=node('div');
   field.append(node('dt',label),node('dd',value||'Não informado'));
   metadata.append(field);
  }
  const disciplines=node('section');
  disciplines.className='se7-result-disciplines';
  disciplines.append(node('h4','Disciplinas e notas da prova'));
  const rows=node('dl');
  for(const score of Object.values(result.scores||{})){
   const row=node('div');
   row.append(node('dt',score.name),node('dd',score.grade==null?'—':gradeFormat.format(score.grade)+' / 5'));
   if(score.annulled)row.append(node('small',score.annulled+' questão anulada; nota calculada sobre '+score.total+' questões válidas.'));
   rows.append(row);
  }
  if(rows.childElementCount)disciplines.append(rows);
  else disciplines.append(node('p','Nenhuma nota por disciplina disponível.'));
  body.append(metadata,disciplines,cardViewer(image));
  if(key&&questions){
   body.append(node('h4','Gabarito da minha versão'));
   questions.forEach((q,i)=>{
    const box=node('section');
    box.className='se7-exam-card';
    box.append(node('strong',(i+1)+'. '+q.subjectName),node('p',q.text),
     node('p',q.annulled?'Questão anulada — pontos redistribuídos entre as questões válidas.':'Resposta correta: '+String.fromCharCode(65+q.correct)+' — '+q.options[q.correct]));
    body.append(box);
   });
  }else if(key)body.append(node('p','Gabarito indisponível neste período.'));
  dialog.append(header,body);
  dialog.onclose=()=>dialog.remove();
  document.body.append(dialog);
  dialog.showModal();
 }catch(e){alert(e.message);}
}
async function refresh(force=false){const id=typeof alunoLogado==='undefined'?'':alunoLogado?.id||'';if(id!==owner){owner=id;lastFetch=0;results=[];clearTimeout(expiryTimer);document.getElementById('se7-student-exam-keys')?.replaceChildren();document.getElementById('se7-student-exam-results')?.replaceChildren();}if(inFlight)return inFlight;if(!force&&Date.now()-lastFetch<300000)return;inFlight=refreshNow().finally(()=>inFlight=null);return inFlight;}
async function refreshNow(){if(typeof alunoLogado==='undefined'||!alunoLogado?.id||alunoLogado.portalMustChangePassword)return;try{const id=owner,data=await SE7.api('exam-results');if(id!==owner||id!==alunoLogado?.id)return;results=data.results;lastFetch=Date.now();let cards=document.getElementById('se7-student-exam-keys');if(!cards){cards=node('section');cards.id='se7-student-exam-keys';document.getElementById('container-btn-carteirinha')?.after(cards);}cards.replaceChildren();clearTimeout(expiryTimer);const transitions=results.flatMap(r=>[r.keyAvailableAt,r.keyExpiresAt].filter(at=>Number.isFinite(at)&&at>r.serverTime).map(at=>at-r.serverTime));if(transitions.length){const remaining=Math.min(...transitions);expiryTimer=setTimeout(()=>{cards.replaceChildren();document.querySelectorAll('dialog[data-exam-key]').forEach(d=>d.close());void refresh(true);},Math.max(1,Math.min(remaining+1000,2147483647)));}for(const r of results.filter(r=>r.keyAvailable)){const b=node('button');b.className='se7-exam-student-card';b.append(node('strong','Gabarito do '+r.title+' — '+r.semester),node('small','Consultar o gabarito da minha prova'));b.onclick=()=>open(r.id,true);cards.append(b);}let notes=document.getElementById('se7-student-exam-results');if(!notes){notes=node('section');notes.id='se7-student-exam-results';document.getElementById('grades-list')?.after(notes);}notes.replaceChildren();for(const r of results){const box=node('section');box.className='se7-exam-card';box.append(node('strong',r.title+' — '+r.semester));const b=node('button','Ver avaliação corrigida / meu cartão');b.className='se7-exam-button';b.onclick=()=>open(r.id,r.keyAvailable);box.append(b);notes.append(box);}}catch(e){console.warn('SE7: avaliações não carregadas.',e.message);}}
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')void refresh();});document.addEventListener('click',e=>{if(e.target.closest('[onclick*=grades],[onclick*=notas]'))void refresh();});window.SE7ExamsStudent={refresh,open};})();
