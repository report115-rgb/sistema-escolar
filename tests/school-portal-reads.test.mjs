import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

function script(file, start, end) {
 const html=readFileSync(new URL('../'+file,import.meta.url),'utf8');
 const first=html.indexOf(start),last=html.indexOf(end,first);
 assert.ok(first>=0&&last>first);
 return html.slice(first,last);
}

test('Financeiro não assina todas as faturas ao iniciar ou abrir uma ficha individual',()=>{
 const subscriptions=[];
 const listen=filters=>(receive,error)=>{
  const entry={filters,receive,error,stopped:false};
  subscriptions.push(entry);
  return ()=>{entry.stopped=true;};
 };
 const context={
  db:{collection:name=>{
   assert.equal(name,'financeLogs');
   return {where:(...query)=>({onSnapshot:listen(query)}),onSnapshot:listen([])};
  }},
  financeLogs:[],faturasPorAluno:new Map(),relatorioFaturas:'loading',
  SE7Finance:{sort(){}},SE7Agreements:{isProposalOpen:()=>false},
  document:{getElementById:()=>({style:{display:'none'}})},
  renderizarFaturasDoAlunoSelecionado(){},renderizarPagamentosMensais(){},console
 };
 const result=runInNewContext(
  script('app-financeiro.html','        let cancelarFaturasGerais','        function iniciarDadosColaboradores()')+
  '\n({iniciarFaturasDoAluno,iniciarFaturasFinanceiro,encerrarConsultaFaturasAluno})',context);
 const start=script('app-financeiro.html','        async function carregarDadosNuvem()','        let cancelarFaturasGerais');
 assert.doesNotMatch(start,/iniciarFaturasFinanceiro\s*\(/);
 assert.equal(subscriptions.length,0);
 result.iniciarFaturasDoAluno('aluno-a');
 result.iniciarFaturasDoAluno('aluno-a');
 assert.deepEqual(subscriptions.map(entry=>entry.filters),[['studentId','==','aluno-a'],['alunoId','==','aluno-a']]);
 const doc=(id,data)=>({id,data:()=>data});
 subscriptions[0].receive([doc('nova',{studentId:'aluno-a'}),doc('mista',{studentId:'aluno-a',alunoId:'aluno-a'})]);
 subscriptions[1].receive([doc('mista',{studentId:'aluno-a',alunoId:'aluno-a'}),doc('antiga',{alunoId:'aluno-a'})]);
 assert.equal(context.faturasPorAluno.get('aluno-a').length,3);
 result.encerrarConsultaFaturasAluno();
 assert.equal(subscriptions.filter(entry=>entry.stopped).length,2);
 result.iniciarFaturasDoAluno('aluno-b');
 result.iniciarFaturasFinanceiro();
 result.iniciarFaturasFinanceiro();
 assert.equal(subscriptions.filter(entry=>entry.filters.length===0).length,1);
 subscriptions.at(-1).receive({docs:[doc('nova',{studentId:'aluno-a'}),doc('outra',{studentId:'aluno-b'})]});
 assert.equal(subscriptions.filter(entry=>entry.stopped).length,4);
 assert.equal(context.relatorioFaturas,'ready');
 assert.equal(context.faturasPorAluno.get('aluno-b').length,1);
});

test('Portal do Aluno compartilha consulta entre inicialização e financeiro sem cruzar alunos',async()=>{
 let clock=0,requests=[];
 const wait=[];
 const context={
  Date:{now:()=>clock},
  db:{collection:name=>{
   assert.equal(name,'financeLogs');
   return {where:(field,operator,id)=>{
    assert.equal(field,'studentId');assert.equal(operator,'==');
    return {get:()=>{
     requests.push(id);
     return new Promise(resolve=>wait.push(()=>resolve({docs:[{id:'f-'+id,data:()=>({studentId:id})}]})));
    }};
   }};
  }}
 };
 const query=runInNewContext(
  script('app-aluno.html','        let se7FaturasAluno','        async function verificarTodasPendencias()')+
  '\nconsultarFaturasAluno',context);
 const first=query({id:'a'}),concurrent=query({id:'a'});
 assert.equal(first,concurrent);
 wait.shift()();
 assert.equal((await first)[0].studentId,'a');
 assert.equal((await query({id:'a'}))[0].studentId,'a');
 clock=31000;
 const refreshed=query({id:'a'}),different=query({id:'b'});
 wait.shift()();wait.shift()();
 assert.equal((await refreshed)[0].id,'f-a');
 assert.equal((await different)[0].id,'f-b');
 assert.deepEqual(requests,['a','a','b']);
});
