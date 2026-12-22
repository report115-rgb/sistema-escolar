import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
test('cartões por semestre, vários resultados, preserva dados e abrir cartão com anulação',async()=>{
 class Element{
  constructor(tag){this.tag=tag;this.children=[];this.dataset={};this.style={};this.value='';this.events={};this.isConnected=false;}
  get childElementCount(){return this.children.length;}
  append(...children){this.children.push(...children);for(const c of children)c.isConnected=this.isConnected;}
  replaceChildren(...children){this.children=[];this.append(...children);}
  after(child){body.append(child);}
  addEventListener(n,fn){this.events[n]=fn;}
  setAttribute(){}
  showModal(){this.isConnected=true;}
  close(){this.onclose?.();}
  remove(){this.isConnected=false;body.children=body.children.filter(c=>c!==this);}
 }
 const body=new Element('body');body.isConnected=true;
 const root=new Element('button'),count=new Element('small'),home=new Element('div');
 const panel={hidden:false,dataset:{studentId:'aluno',courseId:'tecnico'}};
 const fixed={'se7-open-saved-cards':root,'se7-saved-cards-count':count,'container-btn-carteirinha':home,'se7-technical-notes':panel};
 const walk=(n,fn)=>fn(n)||n.children.map(c=>walk(c,fn)).find(Boolean);
 const document={body,createElement:tag=>new Element(tag),addEventListener(){},getElementById:id=>fixed[id]||walk(body,n=>n.id===id?n:null),querySelectorAll:()=>[]};
 const items=[{id:'a',semester:'2026/2',title:'Simulado',eventDate:'2026-12-19',keyAvailable:false},{id:'b',semester:'2026/1',title:'Simulado anterior',eventDate:'2026-06-15',keyAvailable:false},{id:'c',semester:'2026/2',title:'Avaliação adicional',eventDate:'2026-11-19',keyAvailable:false}];
 const calls=[],window={};
 const context={window,document,alunoLogado:{id:'aluno',courseId:'tecnico'},SE7:{api:async(action,payload)=>{calls.push([action,payload]);return action==='exam-results'?{results:items}:{result:{title:'Simulado',semester:'2026/2',scores:{s:{name:'Saúde',grade:5,annulled:1,total:4}}},image:'foto',questions:null};}},Intl,Date,console,alert:err=>{throw Error(err)},setTimeout,clearTimeout};
 runInNewContext(readFileSync(new URL('../assets/se7-exam-student.js',import.meta.url),'utf8'),context);
 await window.SE7ExamsStudent.refresh();
 assert.match(count.textContent,/3 cartões/);
 await root.events.click();
 const picker=body.children.find(n=>n.className?.includes('se7-card-picker'));
 assert(picker);
 const select=walk(picker,n=>n.tag==='select'?n:null);
 assert.deepEqual(select.children.map(n=>n.textContent),['Selecione o semestre','2026/2 (2)','2026/1 (1)']);
 select.value='2026/2';select.onchange();
 const list=walk(picker,n=>n.className==='se7-card-picker-list'?n:null);
 assert.equal(list.children.length,2);
 assert.equal(list.children[0].children[0].textContent,'Simulado');
 list.children[0].children.find(n=>n.tag==='button').onclick();
 await new Promise(resolve=>setImmediate(resolve));
 assert.equal(calls.at(-1)[0],'exam-result');assert.equal(calls.at(-1)[1].id,'a');
 const result=body.children.find(n=>n.className==='se7-exam-dialog se7-result-dialog');
 assert(result);assert(walk(result,n=>n.textContent?.includes('questão anulada')?n:null));
 assert.equal(walk(result,n=>n.tag==='img'?n:null).src,'foto');
 const technicalCalls=calls.length;
 context.alunoLogado={id:'outro-aluno',courseId:'prova-unica'};
 await window.SE7ExamsStudent.refresh(true);
 await root.events.click();
 await window.SE7ExamsStudent.open('a');
 assert.equal(calls.length,technicalCalls);
});
test('atalhos estão antes da lista de notas e sem reordenação dos registros',()=>{
 const html=readFileSync(new URL('../app-aluno.html',import.meta.url),'utf8');
 assert(html.indexOf('se7-open-saved-cards')<html.indexOf('id="grades-list"'));
 assert.match(html,/<details class="se7-notes-section" id="se7-notes-disciplines">/);
});

test('a lista direta é restaurada ao trocar de Técnico para EJA ou outro curso',()=>{
 const html=readFileSync(new URL('../app-aluno.html',import.meta.url),'utf8');
 const start=html.indexOf('function organizarNotasDoPortal(');
 const end=html.indexOf("            const navDiploma=",start);
 const functions=html.slice(start,end)+'\n}';
 const panel={hidden:true,dataset:{}};
 const grades={classList:{toggle(name,enabled){this[name]=enabled;}}};
 const notes={open:false,append(node){node.parentElement=this;heading.nextElementSibling=panel;}};
 const heading={hidden:false,nextElementSibling:grades,after(node){node.parentElement=tab;this.nextElementSibling=node;}};
 const tab={};
 grades.parentElement=tab;
 const elements={'se7-technical-notes':panel,'se7-direct-notes-heading':heading,'se7-notes-disciplines':notes,'grades-list':grades};
 const context={document:{getElementById:id=>elements[id]},window:{},isAlunoEJA:false,alunoLogado:{id:'aluno',courseId:'tecnico'}};
 runInNewContext(functions,context);
 context.adaptarPainelPorModalidadeCurso({nivel:'Técnico',name:'Enfermagem'});
 assert.equal(panel.hidden,false);
 assert.equal(heading.hidden,true);
 assert.equal(grades.parentElement,notes);
 notes.open=true;
 for(const course of [{ejaMode:'prova-unica',nivel:'Técnico'},{ejaMode:'modular'},{sigla:'EJA'},{nivel:'Graduação',name:'Enfermagem'}]){
  context.adaptarPainelPorModalidadeCurso(course);
  assert.equal(panel.hidden,true);
  assert.equal(heading.hidden,false);
  assert.equal(notes.open,false);
  assert.equal(grades.parentElement,tab);
 }
});
