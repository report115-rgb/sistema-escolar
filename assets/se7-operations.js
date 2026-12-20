
import {operationalIssues} from './se7-operational-model.js';
const metrics=new Map(),storageKey='se7-device-performance';
const labels={sheet:'Abertura da ficha',search:'Busca de alunos',finance:'Abertura do financeiro'};
try{
 const saved=JSON.parse(localStorage.getItem(storageKey)||'{}');
 for(const key of Object.keys(labels))if(Array.isArray(saved[key]))metrics.set(key,saved[key].filter(n=>Number.isFinite(n)&&n>=0).slice(-40));
}catch{}
function start(key){
 const initial=performance.now();
 let finished=false;
 return ()=>{
  if(finished||!Object.hasOwn(labels,key))return;
  finished=true;
  requestAnimationFrame(()=>requestAnimationFrame(()=>{
   const samples=metrics.get(key)||[];
   samples.push(Math.round(performance.now()-initial));
   metrics.set(key,samples.slice(-40));
   try{localStorage.setItem(storageKey,JSON.stringify(Object.fromEntries(metrics)));}catch{}
  }));
 };
}
const kinds={document:'Documentos aguardando análise',enrollment:'Matrículas a completar',finance:'Pagamentos em conferência'};
const role=()=>{try{return JSON.parse(sessionStorage.getItem('usuario_logado')||'{}').perfil;}catch{return ''; }};
const el=(tag,label)=>{const n=document.createElement(tag);if(label!==undefined)n.textContent=label;return n;};
const button=(label,run)=>{const b=el('button',label);b.type='button';b.addEventListener('click',run);return b;};
function open(){
 const profile=role(),canReview=['master','secretaria'].includes(profile),canFinance=['master','financeiro'].includes(profile);
 if(!canReview&&!canFinance)return;
 const dialog=el('dialog');dialog.className='se7-operations-dialog';dialog.setAttribute('aria-labelledby','se7-operations-title');
 const heading=el('h2','Acompanhamento do Matriz');heading.id='se7-operations-title';
 const header=el('header');header.append(heading,button('Fechar',()=>dialog.close()));
 const nav=el('nav'),content=el('section');nav.setAttribute('aria-label','Acompanhamento do Matriz');
 const tabs={issues:button('Pendências',()=>render('issues')),performance:button('Desempenho',()=>render('performance'))};
 nav.append(...Object.values(tabs));dialog.append(header,nav,content);
 function go(item){
  dialog.close();
  if(item.kind==='document'){
   const main=document.querySelector('#main-tabs-nav button[onclick*="tab-gestion-students"]');
   openTab({currentTarget:main},'tab-gestion-students');
   document.getElementById('btn-validar-documentacao')?.click();
   const input=document.getElementById('select-aluno-validacao');
   if(input)input.value=item.id;
   renderizarDocumentosAlunoGestao(item.id);
   document.getElementById('container-validacao-docs')?.scrollIntoView({block:'start'});
  }else if(item.kind==='enrollment')editarAluno(item.id);
  else window.SE7MatrizFinance?.open(item.id);
 }
 function render(view){
  for(const [key,b] of Object.entries(tabs))b.setAttribute('aria-pressed',String(key===view));
  content.replaceChildren();
  if(view==='performance'){
   content.append(el('p','Medições deste navegador. Cada operação conserva até 40 amostras recentes.'));
   const table=el('table'),head=el('tr'),thead=el('thead'),tbody=el('tbody');
   for(const title of ['Operação','Amostras','Mediana','P95'])head.append(el('th',title));
   thead.append(head);table.append(thead,tbody);
   for(const [id,label] of Object.entries(labels)){
    const values=[...(metrics.get(id)||[])].sort((a,b)=>a-b);
    const quantile=p=>values.length?values[Math.ceil(values.length*p)-1]+' ms':'—';
    const tr=el('tr');for(const v of [label,values.length,quantile(.5),quantile(.95)])tr.append(el('td',v));tbody.append(tr);
   }
   content.append(table,button('Atualizar medições',()=>render('performance')));return;
  }
  const items=operationalIssues({students,courses,invoices:financeLogs,
   documentQueue:canReview?obterFilaDocumentos():[],canReview,canFinance});
  const filter=el('select');filter.setAttribute('aria-label','Tipo de pendência');filter.append(new Option('Todas ('+items.length+')',''));
  for(const [key,label] of Object.entries(kinds)){
   if((key==='finance'&&!canFinance)||(key!=='finance'&&!canReview))continue;
   filter.append(new Option(label+' ('+items.filter(item=>item.kind===key).length+')',key));
  }
  const toolbar=el('div');toolbar.className='se7-operations-controls';
  toolbar.append(filter,button('Atualizar lista',()=>render('issues')));
  const list=el('div');const date=new Intl.DateTimeFormat('pt-BR',{timeZone:'America/Belem'});
  function draw(){
   const filtered=items.filter(item=>!filter.value||item.kind===filter.value);
   list.replaceChildren();
   if(!filtered.length){list.append(el('p','Nenhuma pendência encontrada.'));return;}
   function append(start){
    for(const item of filtered.slice(start,start+30)){
     const card=el('article'),info=el('div');
     info.append(el('strong',item.name||'Aluno'),el('p',kinds[item.kind]+' · '+item.detail));
     const days=item.at?Math.max(0,Math.floor((Date.now()-item.at)/86400000)):null;
     info.append(el('small',item.at?date.format(item.at)+' · '+(days===0?'Hoje':days+' dia'+(days===1?'':'s')):'Data da pendência não registrada'));
     card.append(info,button(({document:'Analisar',enrollment:'Abrir matrícula',finance:'Abrir financeiro'})[item.kind],()=>go(item)));
     list.append(card);
    }
    if(start+30<filtered.length){
     const more=button('Mostrar mais',()=>{more.remove();append(start+30);});list.append(more);
    }
   }
   append(0);
  }
  filter.addEventListener('change',draw);content.append(toolbar,list);draw();
 }
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);render('issues');dialog.showModal();
}
window.SE7Operations={open,start};
document.getElementById('se7-operations-open')?.addEventListener('click',open);
document.getElementById('se7-bell-operations-open')?.addEventListener('click',()=>{
 const bell=document.getElementById('se7-master-alert-trigger');
 if(bell?.getAttribute('aria-expanded')==='true')bell.click();
 open();
});
