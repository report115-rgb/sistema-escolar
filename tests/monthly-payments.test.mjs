import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import test from 'node:test';
import {runInNewContext} from 'node:vm';

const context = {window:{}};
for (const script of ['se7-finance-dates.js','se7-monthly-payments.js']) {
 runInNewContext(readFileSync(new URL('../assets/'+script,import.meta.url),'utf8'),context);
}
const {reportForMonth} = context.window.SE7MonthlyPayments;

test('filtra pelo vencimento de referência e inclui baixas manuais e Asaas pagas em outro mês',()=>{
 const manual={alunoId:'ana',vencimento:'10/12/2026',dataPagamento:'03/01/2027',status:'PAGO (Baixa App Mobile)',valor:'100,00'};
 const asaas={studentId:'bia',date:'2027-01-15',asaasReplacementOriginalDueDate:'2026-12-12',status:'PAGO',asaasPaidValueCents:9700};
 const {paid:rows}=reportForMonth([manual,asaas,{...manual,vencimento:'10/11/2026',dataPagamento:'03/12/2026'},
  {...manual,status:'PENDENTE'},{...asaas,status:'ESTORNADO (ASAAS)'},{...asaas,asaasReview:true}],
  {ana:{fullname:'Ana'},bia:{fullname:'Bia'}},'2026-12');
 assert.deepEqual(Array.from(rows,row=>row.name),['Ana','Bia']);
 assert.equal(rows[0].paymentDate,'2027-01-03');
 assert.equal(rows[0].paid,'');
 assert.equal(rows[1].referenceDate,'2026-12-12');
 assert.match(rows[1].paid,/97,00/);
});

test('meses inválidos e registros de baixa sem referência não entram no relatório',()=>{
 const rows=[{alunoId:'id',alunoNome:'Érica',status:'PAGO',dataPagamento:'2026-12-04'}];
 assert.equal(reportForMonth(rows,{},'2026-13').paid.length,0);
 assert.equal(reportForMonth(rows,{},'2026-12').paid.length,0);
});

test('agrupa pendências por matrícula e inclui outros meses sem contar cancelamentos ou acordos antigos',()=>{
 const invoice=(studentId,date,status='PENDENTE',more={})=>({studentId,date,status,amount:100,...more});
 const invoices=[
  invoice('ana','2026-12-05'),invoice('ana','2026-12-12'),invoice('ana','2026-11-04','VENCIDO'),
  invoice('ana','2027-01-10'),invoice('ana','2026-10-06','CANCELADO (RENEGOCIADO)'),
  invoice('ana','2026-09-06','PENDENTE',{renegotiationLock:true}),
  invoice('ana','2026-08-06','PENDENTE',{asaasReview:true}),
  invoice('bia','2026-11-04'), invoice('bia','2026-12-02','PAGO'),
  invoice('carlos','2027-02-10','PENDENTE',{asaasReplacementOriginalDueDate:'2026-12-09',asaasReplacementDueDate:'2027-02-10'})
 ];
 const {paid,pending}=reportForMonth(invoices,{ana:{fullname:'Ana'},bia:{fullname:'Bia'},carlos:{fullname:'Carlos'}},'2026-12','2026-12-10');
 assert.deepEqual(Array.from(paid,row=>row.name),['Bia']);
 assert.deepEqual(Array.from(pending,row=>[row.name,row.selected.length,row.open.length]),[['Ana',2,4],['Carlos',1,1]]);
 assert.deepEqual(Array.from(pending[0].open.filter(row=>row.overdue),row=>row.referenceDate),['2026-12-05','2026-11-04']);
 assert.equal(pending[1].open[0].overdue,false);
});
