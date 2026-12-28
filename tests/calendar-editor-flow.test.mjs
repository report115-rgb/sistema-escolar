import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const html=readFileSync(new URL('../index.html',import.meta.url),'utf8');
const editor=html.slice(html.indexOf('        let contextoEdicaoCalendario'),html.indexOf('        async function excluirCalendario'));

test('salvar docente em sequência restaura a lista, a posição e os filtros do calendário',async()=>{
 const nodes=new Map(), writes=[], restored=[];
 const dates=['2027-01-09','2027-01-16','2027-01-23'];
 const selection={courseId:'enf',poloId:'colares',classId:'turma',semestre:'2027/1'};
 const blocks=['Libras','Primeiros Socorros'].map((subject,i)=>({id:'evento'+i,...selection,subject,dates}));
 let failWrite=false,focused=null;
 const get=id=>{
  if(!nodes.has(id))nodes.set(id,{
   value:'',style:{},scrollTop:0,open:false,
   closest(){return this;},showModal(){this.open=true;},close(){this.open=false;},
   querySelectorAll(){return blocks.map(row=>({dataset:{calendarEditId:row.id},focus(){focused=row.id;}}));}
  });
  return nodes.get(id);
 };
 const list=get('calendar-saved-panel');
 list.open=true;list.scrollTop=420;
 for(const [filter,key] of [['course','courseId'],['polo','poloId'],['class','classId'],['semester','semestre']]){
  get('manage-cal-'+filter).value=selection[key];
 }
 const context={
  document:{getElementById:get},classes:[{id:'turma',poloId:'colares'}],courses:[{id:'enf',name:'Técnico'}],
  academicCalendars:blocks,SE7SubjectKind:{moduleOf:()=>'',description:()=>''},
  docenteSelecionadoCalendario:()=>({teacherId:'fernando',teacherName:'Fernando'}),
  permiteDocenteNoCalendario:()=>true,preencherDocentesCalendario(){},registrarLogAuditoria(){},
  alert(message){assert.fail(message);},
  atualizarFiltrosGerenciarCalendarios(_,values){restored.push({...values});list.scrollTop=0;},
  db:{collection:()=>({doc:id=>({update:async data=>{
   if(failWrite)throw Error('Falha de rede');
   writes.push({id,data});
   if(writes.length===1){list.close();list.scrollTop=0;}
  }})})}
 };
 runInNewContext(editor,context);
 context.abrirModalEditarCalendario('evento0');
 await context.salvarEdicaoCalendario();
 assert.equal(list.open,true);
 assert.equal(list.scrollTop,420);
 assert.equal(focused,'evento0');
 assert.deepEqual(restored[0],{...selection,scrollTop:420});
 assert.equal(blocks[0].teacherName,'Fernando');
 assert.equal(writes[0].data.dates.join(','),dates.join(','));

 context.abrirModalEditarCalendario('evento1');
 failWrite=true;
 await context.salvarEdicaoCalendario();
 assert.equal(get('modal-editar-calendario').open,true);
 assert.match(get('edit-cal-save-status').textContent,/Falha de rede/);
 assert.equal(writes.length,1);

 failWrite=false;
 await context.salvarEdicaoCalendario();
 assert.equal(get('modal-editar-calendario').open,false);
 assert.equal(list.open,true);
 assert.equal(list.scrollTop,420);
 assert.equal(focused,'evento1');
 assert.deepEqual(restored[1],restored[0]);
 assert.equal(writes[1].id,'evento1');
});

test('a lista mostra datas, docentes e feriados antes da prévia e mantém os botões de edição',()=>{
 const section=html.slice(html.indexOf('        function rotuloEventoCalendario'),html.indexOf('        let contextoEdicaoCalendario'));
 const fields={
  'calendar-saved-panel':{open:true,scrollTop:120},
  'manage-cal-course':{value:'enf'},
  'manage-cal-class':{value:'turma'},
  'manage-cal-semester':{value:'2027/1'},
  'manage-cal-results':{style:{}}
 };
 const edit={dataset:{calendarEditId:'aula'}},remove={dataset:{calendarDeleteId:'feriado'}};
 const tbody={innerHTML:'',querySelectorAll:selector=>selector==='[data-calendar-edit-id]'?[edit]:[remove]};
 fields['tabela-gerenciar-calendarios']=tbody;
 const calls=[],courseId='enf',classId='turma',semestre='2027/1';
 const context={
  document:{getElementById:id=>fields[id]},
  academicCalendars:[
   {id:'aula',courseId,classId,semestre,subject:'Libras',teacherName:'Fernando & Silva',dates:['2027-01-09','2027-01-16']},
   {id:'feriado',courseId,classId,semestre,subject:'Feriado / Sem aula',eventType:'holiday',holidayName:'Recesso',dates:['2027-01-23']}
  ],
  SE7Safe:{escape:value=>String(value).replaceAll('&','&amp;')},
  SE7CalendarState:{attributes:()=>''},SE7LessonChange:{badge:()=>''},
  renderizarCalendarioSemestralAdmin(){
   assert.match(tbody.innerHTML,/09\/01\/2027/);
   assert.match(tbody.innerHTML,/16\/01\/2027/);
   assert.match(tbody.innerHTML,/Feriado \/ Sem aula · Recesso/);
   assert.match(tbody.innerHTML,/Docente: Fernando &amp; Silva/);
   assert.match(tbody.innerHTML,/data-calendar-edit-id="feriado"/);
   calls.push('calendário');
  },
  abrirModalEditarCalendario:id=>calls.push(id),
  excluirCalendario:id=>calls.push(id)
 };
 runInNewContext(section+'\nrenderizarTabelaGerenciarCalendarios();',context);
 assert.equal(fields['manage-cal-results'].style.display,'block');
 edit.onclick();
 remove.onclick();
 assert.deepEqual(calls,['calendário','aula','feriado']);
});
