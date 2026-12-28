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
