/* Fila de documentação: recebe atualizações da escuta Firestore já existente no Matriz. */
const documentosAnalisadosNaTela = new Map();
const analisesDocumentosEmCurso = new Set();
const estiloAlertaDocumentos = document.createElement('style');
estiloAlertaDocumentos.textContent = `
.se7-docs-badge{position:absolute;top:-7px;right:-5px;width:20px;height:20px;display:inline-flex;align-items:center;justify-content:center;border-radius:50%;font-size:14px;font-weight:800;color:white;border:2px solid #06172d;animation:se7-docs-alerta 1.6s ease-in-out infinite;}
.se7-docs-badge[hidden]{display:none;}
@keyframes se7-docs-alerta{0%,100%{background:#dc2626;box-shadow:0 0 5px #ef4444;opacity:1;}50%{background:#0875ff;box-shadow:0 0 12px #2995ff;opacity:.75;}}
@media(prefers-reduced-motion:reduce){.se7-docs-badge{animation:none;background:#dc2626;}}
`;
estiloAlertaDocumentos.textContent += `
.se7-document-result{width:min(420px,calc(100% - 28px));padding:20px}
.se7-document-result i{font-size:1.55rem;color:#fbbf24}
.se7-document-result i[data-success=true]{color:#34d399}
.se7-document-result h2{margin:8px 0;font-size:1.15rem;font-weight:750}
.se7-document-result p{margin:0 0 16px;line-height:1.5;overflow-wrap:anywhere}
.se7-document-result button{width:100%;min-height:44px}
`;
document.head.append(estiloAlertaDocumentos);

estiloAlertaDocumentos.textContent += `
.se7-doc-review{width:min(840px,calc(100% - 20px));max-height:calc(100dvh - 24px);padding:16px;overflow:auto}
.se7-doc-review h2{font-size:1.15rem;font-weight:750;margin:0 0 4px}
.se7-doc-review iframe{display:block;width:100%;height:clamp(235px,49dvh,520px);background:white;border:1px solid #64748b;border-radius:10px;margin:12px 0}
.se7-doc-review textarea{width:100%;min-height:72px;resize:vertical;background:#0f172a;color:#f8fafc;border:1px solid #64748b;border-radius:8px;padding:8px}
.se7-doc-review button,.se7-doc-review a{min-height:40px}
.se7-doc-actions{display:flex;flex-wrap:wrap;gap:8px}
.se7-doc-actions>*{flex:1 1 130px}
.se7-exam-dialog.se7-doc-review button{margin:0;min-height:44px}
.se7-exam-dialog.se7-doc-review button.bg-emerald-700{background:#047857;border-color:#059669}
.se7-exam-dialog.se7-doc-review button.bg-red-700{background:#b91c1c;border-color:#dc2626}
.se7-exam-dialog.se7-doc-review button.bg-slate-700{background:#334155;border-color:#64748b}
`;
function mostrarAvisoDocumentos(titulo,mensagem,success=false){
 const make=(tag,text)=>{const el=document.createElement(tag);if(text)el.textContent=text;return el;};
 const dialog=make('dialog');dialog.className='se7-exam-dialog se7-document-result';
 dialog.setAttribute('aria-labelledby','se7-document-result-title');
 dialog.setAttribute('aria-describedby','se7-document-result-message');
 const icon=make('i');icon.className=success?'fa-solid fa-circle-check':'fa-solid fa-circle-exclamation';
 icon.dataset.success=String(success);
 icon.setAttribute('aria-hidden','true');
 const heading=make('h2',titulo);heading.id='se7-document-result-title';
 const description=make('p',mensagem);description.id='se7-document-result-message';
 const close=make('button','Entendi');close.type='button';close.autofocus=true;
 close.className='px-4 py-2 rounded-lg bg-blue-700 text-white font-semibold';
 close.onclick=()=>dialog.close();
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 dialog.append(icon,heading,description,close);
 document.body.append(dialog);
 dialog.showModal();
}

function podeRevisarDocumentos(){try{return ['master','secretaria'].includes(JSON.parse(sessionStorage.getItem('usuario_logado')||'{}').perfil);}catch{return false;}}
function assinaturaEnvioDocumento(info){return JSON.stringify([info?.submissionId||'',info?.submittedAt||'',info?.driveUrl||'',info?.fileUrl||'',info?.fileName||'']);}
function documentoFoiEnviado(info){return Boolean(info&&(info.submissionId||info.submittedAt||info.driveUrl||info.fileUrl||(info.fileName&&info.fileName!=='Documento em PDF')));}
function estadoDocumento(info){return ['Aprovado','Reprovado'].includes(info?.status)?info.status:documentoFoiEnviado(info)?'Pendente':'Não enviado';}
function rotuloDocumento(info){return ({Aprovado:'Documentação enviada, aprovada',Reprovado:'Documentação enviada, reprovada',Pendente:'Documentação enviada, aguardando análise','Não enviado':'Não enviado'})[estadoDocumento(info)];}
function linkSeguroDocumento(info){
 for(const value of [info?.driveUrl,info?.fileUrl]){
  if(typeof value!=='string'||!value)continue;
  try{const url=new URL(value);if(url.protocol!=='https:'||!['drive.google.com','docs.google.com'].includes(url.hostname)||url.username||url.password)continue;
   const id=url.pathname.match(/\/d\/([A-Za-z0-9_-]+)/)?.[1]||url.searchParams.get('id');
   if(id&&/^[A-Za-z0-9_-]+$/.test(id)){const target=new URL('https://drive.google.com/file/d/'+id+'/view');const key=url.searchParams.get('resourcekey');if(key)target.searchParams.set('resourcekey',key);return target.href;}
  }catch{}
 }return '';
}
function criarElementoDocumento(tag,text,css){const e=document.createElement(tag);if(text)e.textContent=text;if(css)e.className=css;return e;}
function botaoDocumento(text,css,onclick){const b=criarElementoDocumento('button',text,css);b.type='button';b.onclick=onclick;return b;}
function impressaoDocumentos(aluno){return JSON.stringify([aluno.fullname,aluno.code,documentosObrigatoriosDoAluno(aluno).map(t=>t.id),aluno.documentos||{}]);}
const visualizacoesDocumentos=new Map();
function abrirAnaliseDocumento(alunoId,tipo,info,readOnly=false){
 const aluno=students.find(s=>s.id===alunoId);
 const current=aluno?.documentos?.[tipo.id];
 if(!aluno||assinaturaEnvioDocumento(current)!==assinaturaEnvioDocumento(info)||estadoDocumento(current)!==estadoDocumento(info)){
  atualizarFilaDocumentos();return mostrarAvisoDocumentos('Documento atualizado','Confira a versão atual antes de continuar.');
 }
 const url=linkSeguroDocumento(info);
 const pending=info?.analysisPending;
 const final=['Aprovado','Reprovado'].includes(estadoDocumento(info));
 const review=!readOnly&&!final&&documentoFoiEnviado(info)&&podeRevisarDocumentos();
 const dialog=criarElementoDocumento('dialog','','se7-exam-dialog se7-doc-review');
 const heading=criarElementoDocumento('h2',review?(pending?'Continuar análise':'Analisar documento'):'Visualizar documento');
 dialog.setAttribute('aria-label',heading.textContent);
 dialog.append(heading,criarElementoDocumento('p',aluno.fullname+' • '+tipo.label,'text-sm font-semibold'),criarElementoDocumento('p',rotuloDocumento(info),'text-xs mt-1'));
 if(url&&estadoDocumento(info)!=='Reprovado'){
  const link=criarElementoDocumento('a','Abrir PDF no Google Drive','inline-flex items-center text-sm underline mt-2');
  link.href=url;link.target='_blank';link.rel='noopener noreferrer';dialog.append(link);
  const preview=document.createElement('iframe');preview.title='Prévia de '+tipo.label;const previewUrl=new URL(url);previewUrl.pathname=previewUrl.pathname.replace(/\/view$/,'/preview');preview.src=previewUrl.href;preview.referrerPolicy='no-referrer';dialog.append(preview);
  dialog.append(criarElementoDocumento('p','Se a prévia não carregar, utilize o link acima.','text-xs opacity-80'));
 }else dialog.append(criarElementoDocumento('p',estadoDocumento(info)==='Reprovado'?'O arquivo reprovado não está disponível nesta ficha.':'Não há um link válido para visualizar este PDF.','text-sm mt-3'));
 if(estadoDocumento(info)==='Reprovado')dialog.append(criarElementoDocumento('p','Motivo: '+(info.motivoReprovacao||'Não informado.'),'text-sm text-red-400 mt-2'));
 const actions=criarElementoDocumento('div','','se7-doc-actions mt-3');
 const close=botaoDocumento(review?'Cancelar':'Fechar','px-3 py-2 rounded-lg bg-slate-700 text-white',()=>dialog.close());
 let busy=false;
 if(review){
  if(pending)dialog.append(criarElementoDocumento('p','Decisão ainda não concluída. Confira o documento e escolha novamente.','text-sm mt-3'));
  const field=criarElementoDocumento('label','Motivo da reprovação (obrigatório para reprovar)','block text-xs mt-3');
  const reason=document.createElement('textarea');reason.maxLength=2000;reason.value=pending?.reason||'';field.append(reason);dialog.append(field);
  reason.oninput=()=>reason.setCustomValidity('');
  const decide=async(status,control)=>{
   if(busy)return;
   if(status==='Reprovado'&&!reason.value.trim()){reason.setCustomValidity('Informe o motivo da reprovação.');reason.reportValidity();return;}
   busy=true;const controls=[approve,reject,close,reason],disabled=controls.map(c=>c.disabled);controls.forEach(c=>c.disabled=true);
   try{
    const saved=await atualizarStatusDocumento(alunoId,tipo.id,status,reason.value,{reconsider:Boolean(pending),expected:assinaturaEnvioDocumento(info),control,dialog});
    if(saved&&dialog.open)dialog.close();
   }finally{busy=false;controls.forEach((c,i)=>c.disabled=disabled[i]);}
  };
  const approve=botaoDocumento('Aprovar documento','px-3 py-2 rounded-lg bg-emerald-700 text-white font-semibold',()=>decide('Aprovado',approve));approve.disabled=!url;
  const reject=botaoDocumento('Reprovar documento','px-3 py-2 rounded-lg bg-red-700 text-white font-semibold',()=>decide('Reprovado',reject));
  actions.append(approve,reject);
 }
 actions.append(close);dialog.append(actions);
 dialog.addEventListener('cancel',e=>{if(busy)e.preventDefault();});
 dialog.addEventListener('close',()=>dialog.remove(),{once:true});
 document.body.append(dialog);dialog.showModal();
}
function renderizarPainelDocumentos(containerId,alunoId){
 const container=document.getElementById(containerId);if(!container)return;
 const aluno=students.find(s=>s.id===alunoId);container.replaceChildren();
 if(!aluno){visualizacoesDocumentos.delete(containerId);container.textContent='Selecione um aluno para consultar sua documentação.';return;}
 visualizacoesDocumentos.set(containerId,{alunoId,fingerprint:impressaoDocumentos(aluno)});
 const tipos=documentosObrigatoriosDoAluno(aluno);
 const title=criarElementoDocumento('h3','Documentação de '+aluno.fullname,'font-bold text-sm');container.append(title);
 const counts={'Não enviado':0,Pendente:0,Aprovado:0,Reprovado:0};
 tipos.forEach(t=>counts[estadoDocumento(aluno.documentos?.[t.id])]++);
 const summary=criarElementoDocumento('div','','grid grid-cols-2 sm:grid-cols-4 gap-2');
 for(const [status,label] of [['Pendente','Em análise'],['Aprovado','Aprovados'],['Reprovado','Reprovados'],['Não enviado','Não enviados']]){
  const tile=criarElementoDocumento('div','','rounded-lg p-2 border border-slate-500/50');
  tile.append(criarElementoDocumento('p',String(counts[status]),'font-bold text-lg'),criarElementoDocumento('p',label,'text-xs'));summary.append(tile);
 }container.append(summary);
 const colors={'Não enviado':'bg-slate-200 text-slate-700',Pendente:'bg-blue-100 text-blue-800',Aprovado:'bg-emerald-100 text-emerald-800',Reprovado:'bg-red-100 text-red-800'};
 for(const tipo of tipos){
  const info=aluno.documentos?.[tipo.id],status=estadoDocumento(info),url=linkSeguroDocumento(info),pending=info?.analysisPending;
  documentosAnalisadosNaTela.set(alunoId+'/'+tipo.id,assinaturaEnvioDocumento(info));
  const box=criarElementoDocumento('div','','bg-gray-50 dark:bg-slate-900 p-4 rounded-xl border border-gray-200 dark:border-slate-700 space-y-2');
  const header=criarElementoDocumento('div','','flex flex-wrap items-center justify-between gap-2');
  header.append(criarElementoDocumento('strong',tipo.label,'text-sm'),criarElementoDocumento('span',rotuloDocumento(info),'rounded px-2 py-1 text-xs font-semibold '+colors[status]));box.append(header);
  if(info?.fileName&&documentoFoiEnviado(info))box.append(criarElementoDocumento('p',info.fileName,'text-xs break-all'));
  if(status==='Reprovado')box.append(criarElementoDocumento('p','Motivo da reprovação: '+(info.motivoReprovacao||'Não informado.'),'text-xs text-red-600 dark:text-red-400'));
  if(pending&&status==='Pendente')box.append(criarElementoDocumento('p','Decisão pendente de conclusão'+(pending.reason?' — '+pending.reason:''),'text-xs text-amber-600 dark:text-amber-300'));
  if(status==='Pendente'&&podeRevisarDocumentos()){
   box.append(botaoDocumento(pending?'Continuar análise':'Analisar documento','px-3 py-2 bg-blue-700 text-white rounded-lg text-sm font-semibold',()=>abrirAnaliseDocumento(alunoId,tipo,info)));
  }else if(url&&status!=='Reprovado'){
   box.append(botaoDocumento('Visualizar documento','px-3 py-2 bg-blue-700 text-white rounded-lg text-sm font-semibold',()=>abrirAnaliseDocumento(alunoId,tipo,info,true)));
  }
  if(Array.isArray(info?.reviewHistory)&&info.reviewHistory.length){
   const details=criarElementoDocumento('details'),sum=criarElementoDocumento('summary','Histórico de análises','text-xs cursor-pointer');details.append(sum);
   for(const item of [...info.reviewHistory].reverse())details.append(criarElementoDocumento('p',[item.status,item.motivo||'Sem ressalvas',item.reviewedBy?.name||'Secretaria',item.reviewedAt?new Date(item.reviewedAt).toLocaleString('pt-BR'):'Data não registrada'].join(' — '),'text-xs mt-2'));box.append(details);
  }
  container.append(box);
 }
}
function renderizarDocumentosAlunoGestao(alunoId){renderizarPainelDocumentos('container-validacao-docs',alunoId);}
function resumoDocumentosAluno(aluno){const pendentes=[],reprovados=[];for(const tipo of documentosObrigatoriosDoAluno(aluno)){const info=aluno.documentos?.[tipo.id];if(estadoDocumento(info)==='Reprovado')reprovados.push({tipo,info});else if(estadoDocumento(info)==='Pendente')pendentes.push({tipo,info});}return {aluno,pendentes,reprovados};}
function obterFilaDocumentos(){return students.map(resumoDocumentosAluno).filter(item=>item.pendentes.length||item.reprovados.length).sort((a,b)=>(Number(b.pendentes.length>0)-Number(a.pendentes.length>0))||(a.aluno.fullname||'').localeCompare(b.aluno.fullname||'','pt-BR'));}
function atualizarFilaDocumentos(){
 const fila=obterFilaDocumentos(),count=fila.reduce((total,item)=>total+item.pendentes.length,0),badge=document.getElementById('badge-documentos-pendentes');
 if(badge){badge.hidden=!count;badge.setAttribute('aria-label',count+' documento(s) aguardando análise');badge.title=count+' documento(s) aguardando análise';}
 const el=document.getElementById('fila-validacao-documentos'),resumo=document.getElementById('resumo-fila-documentos');
 if(resumo)resumo.textContent=fila.length?fila.length+' aluno(s) na lista • '+count+' documento(s) aguardando análise.':'Nenhum documento enviado aguardando análise ou reprovado.';
 if(el){el.replaceChildren();for(const item of fila){const box=document.createElement('div');box.className='p-4 rounded-xl border border-gray-300 dark:border-slate-600 space-y-2';const name=document.createElement('p');name.className='font-semibold text-sm';name.textContent=item.aluno.fullname+' ('+(item.aluno.code||'Sem matrícula')+')';box.append(name);
 if(item.pendentes.length){const p=document.createElement('p');p.className='text-xs text-blue-600 dark:text-blue-400';p.textContent=item.pendentes.length+' documento(s) aguardando análise';box.append(p);}
 if(item.reprovados.length){const p=document.createElement('p');p.className='text-xs text-red-600 dark:text-red-400';p.textContent='Documentação não aprovada pela secretaria';box.append(p);for(const rejeicao of item.reprovados){const why=document.createElement('p');why.className='text-xs';why.textContent=rejeicao.tipo.label+': '+(rejeicao.info.motivoReprovacao||'Motivo não informado.');box.append(why);}}
 const button=document.createElement('button');button.type='button';button.textContent='Verificar documentação';button.className='px-3 py-2 bg-blue-600 text-white rounded-lg text-xs font-semibold';button.onclick=()=>{const select=document.getElementById('select-aluno-validacao');if(select)select.value=item.aluno.id;renderizarDocumentosAlunoGestao(item.aluno.id);document.getElementById('container-validacao-docs')?.scrollIntoView({block:'start',behavior:'auto'});};box.append(button);el.append(box);}}
 for(const [containerId,view] of visualizacoesDocumentos){
  const atual=students.find(s=>s.id===view.alunoId);
  if(!atual||impressaoDocumentos(atual)!==view.fingerprint)renderizarPainelDocumentos(containerId,atual?.id||'');
 }
}
async function gravarAnaliseDocumento(alunoId,tipoId,status,motivo='',options={}){
 if(!podeRevisarDocumentos())throw Error('Acesso restrito ao master ou secretaria.');
 if(!tiposDocumentosObrigatorios.some(t=>t.id===tipoId)||!['Aprovado','Reprovado'].includes(status))throw Error('Análise inválida.');
 if(status==='Reprovado'&&!motivo.trim())throw Error('Informe o motivo da reprovação.');
 if(motivo.length>2000)throw Error('O motivo deve ter até 2000 caracteres.');
 const local=students.find(s=>s.id===alunoId)?.documentos?.[tipoId],expected=options.expected||documentosAnalisadosNaTela.get(alunoId+'/'+tipoId)||assinaturaEnvioDocumento(local);
 const result=await SE7.api('documents-review',{studentId:alunoId,type:tipoId,status,reason:motivo,expected,reconsider:options.reconsider===true});return result.document;
}
async function atualizarStatusDocumento(alunoId,tipoId,status,motivo='',options={}){
 const key=alunoId+'/'+tipoId;if(analisesDocumentosEmCurso.has(key))return;analisesDocumentosEmCurso.add(key);
 const button=options.control||document.activeElement;
 const control=button?.tagName==='BUTTON'?button:null;
 const label=control?.textContent;
 if(control){control.disabled=true;control.textContent='Aguarde…';}
 try{const info=await gravarAnaliseDocumento(alunoId,tipoId,status,motivo,options);const aluno=students.find(s=>s.id===alunoId);if(aluno){aluno.documentos=aluno.documentos||{};aluno.documentos[tipoId]=info;}atualizarFilaDocumentos();if(typeof registrarLogAuditoria==='function')void registrarLogAuditoria(status+' documento '+tipoId+' de '+(aluno?.fullname||alunoId),'Validação de Documentos');if(options.dialog?.open)options.dialog.close();mostrarAvisoDocumentos('Documento '+status.toLowerCase(),'A decisão foi registrada na ficha do aluno.',true);return true;}
 catch(e){mostrarAvisoDocumentos('Não foi possível concluir a análise',e.message||'Tente novamente.');}finally{analisesDocumentosEmCurso.delete(key);if(control){control.disabled=false;control.textContent=label;}}
}
