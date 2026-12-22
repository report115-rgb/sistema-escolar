import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../assets/se7-documents.js',import.meta.url),'utf8');
function fixture(){
 class Element{
  constructor(tag){this.tagName=tag.toUpperCase();this.children=[];this.textContent='';this.dataset={};this.style={};this.disabled=false;this.open=false;}
  append(...children){this.children.push(...children);}
  replaceChildren(...children){this.children=children;}
  setAttribute(k,v){this[k]=v;}
  addEventListener(){}
  showModal(){this.open=true;}
  close(){this.open=false;}
  remove(){}
  setCustomValidity(v){this.validity=v;}
  reportValidity(){}
 }
 const doc={head:new Element('head'),body:new Element('body'),createElement:t=>new Element(t),getElementById:id=>areas[id]||null};
 const areas={'container-validacao-docs':new Element('section'),'container-validacao-docs-eja':new Element('section')};
 const tipo={id:'rg_cnh',label:'RG ou CNH'},cpf={id:'cpf',label:'CPF'};
 const students=[{id:'a',fullname:'Ana',documentos:{rg_cnh:{status:'Pendente',submissionId:'s1',fileName:'rg.pdf',driveUrl:'https://drive.google.com/file/d/example/view?resourcekey=abc'}}},{id:'b',fullname:'Bia',documentos:{cpf:{status:'Pendente',fileName:'cpf.pdf',driveUrl:'https://drive.google.com/open?id=second'}}}];
 const calls=[];
 const ctx=vm.createContext({document:doc,sessionStorage:{getItem:()=>JSON.stringify({perfil:'master'})},students,tiposDocumentosObrigatorios:[tipo,cpf],documentosObrigatoriosDoAluno:()=>[tipo,cpf],URL,SE7:{api:async(action,body)=>{calls.push({action,body});return {document:{...students.find(s=>s.id===body.studentId).documentos[body.type],status:body.status,analysisPending:null}};}}});
 vm.runInContext(source,ctx);
 const flatten=node=>[node,...node.children.flatMap(flatten)];
 const find=(node,text)=>flatten(node).find(x=>x.textContent===text);
 return {ctx,areas,doc,students,tipo,calls,find,flatten};
}
test('distingue documento não enviado, pendente e analisado',()=>{
 const {ctx}=fixture();
 assert.equal(ctx.estadoDocumento({status:'Pendente',fileName:'Documento em PDF'}),'Não enviado');
 assert.equal(ctx.estadoDocumento({submittedAt:'2026-12-18'}),'Pendente');
 assert.equal(ctx.rotuloDocumento({status:'Aprovado'}),'Documentação enviada, aprovada');
 assert.equal(ctx.rotuloDocumento({status:'Reprovado'}),'Documentação enviada, reprovada');
 assert.equal(ctx.linkSeguroDocumento({driveUrl:'https://fake.example/file/d/test/view'}),'');
 assert.equal(ctx.linkSeguroDocumento({driveUrl:'https://drive.google.com/open?id=abc&resourcekey=key'}),'https://drive.google.com/file/d/abc/view?resourcekey=key');
});
test('painéis geral e EJA independentes usam situação e controles iguais',()=>{
 const {ctx,areas,students,find}=fixture();
 ctx.renderizarDocumentosAlunoGestao('a');ctx.renderizarPainelDocumentos('container-validacao-docs-eja','b');
 assert(find(areas['container-validacao-docs'],'Analisar documento'));
 assert(find(areas['container-validacao-docs-eja'],'Analisar documento'));
 students[1].documentos.cpf.status='Aprovado';ctx.atualizarFilaDocumentos();
 assert(find(areas['container-validacao-docs-eja'],'Documentação enviada, aprovada'));
 assert(find(areas['container-validacao-docs'],'Documentação de Ana'));
});
test('continua análise com prévia, permite corrigir decisão pendente e afeta somente o arquivo selecionado',async()=>{
 const {ctx,doc,students,tipo,calls,find,flatten}=fixture();
 const info=students[0].documentos.rg_cnh;info.analysisPending={status:'Reprovado',reason:'Ilegível'};
 ctx.renderizarDocumentosAlunoGestao('a');ctx.abrirAnaliseDocumento('a',tipo,info);
 const dialog=doc.body.children.at(-1);
 assert.equal(flatten(dialog).find(e=>e.tagName==='IFRAME').src,'https://drive.google.com/file/d/example/preview?resourcekey=abc');
 await find(dialog,'Aprovar documento').onclick();
 assert.equal(calls.length,1);assert.equal(calls[0].body.reconsider,true);assert.equal(calls[0].body.type,'rg_cnh');
 assert.equal(students[0].documentos.rg_cnh.status,'Aprovado');assert.equal(students[1].documentos.cpf.status,'Pendente');
});
test('não permite aprovar documento sem link e impede análise de versão obsoleta',()=>{
 const {ctx,doc,students,tipo,find}=fixture();
 let info=students[0].documentos.rg_cnh;delete info.driveUrl;
 ctx.abrirAnaliseDocumento('a',tipo,info);
 assert.equal(find(doc.body.children.at(-1),'Aprovar documento').disabled,true);
 const old={...info};students[0].documentos.rg_cnh={...info,submissionId:'sub-new'};
 ctx.abrirAnaliseDocumento('a',tipo,old);
 assert(find(doc.body.children.at(-1),'Documento atualizado'));
});
