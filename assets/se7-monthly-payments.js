(() => {
 const finance = window.SE7Finance;
 const clean = value => String(value ?? '').trim();
 const compareNames = new Intl.Collator('pt-BR', {sensitivity:'base', numeric:true});

 function rowsForMonth(invoices, students, month) {
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return [];
  return invoices.flatMap(invoice => {
   if (!/^PAGO(?:\s*$|\s*\()/i.test(clean(invoice.status)) || invoice.asaasReview) return [];
   const referenceDate = [invoice.asaasReplacementOriginalDueDate, invoice.date, invoice.vencimento, invoice.dueDate]
    .map(finance.dateISO).find(Boolean);
   if (!referenceDate?.startsWith(month + '-')) return [];
   const id = invoice.studentId || invoice.alunoId;
   const student = Object.hasOwn(students,id) ? students[id] : undefined;
   const name = student?.fullname || student?.name || invoice.studentName || invoice.alunoNome || invoice.nomeAluno;
   if (!id && !name) return [];
   const paid = invoice.asaasPaidValueCents;
   return [{
    studentId:id || '',
    name:name || 'Aluno sem nome no cadastro',
    enrollment:student?.code || '',
    installment:invoice.description || invoice.descricao || 'Mensalidade',
    referenceDate,
    paymentDate:finance.dateISO(invoice.dataPagamento) || finance.dateISO(invoice.paymentDate),
    method:invoice.formaPagamento || invoice.paymentMethod || '',
    nominal:finance.amountBR(invoice.amount ?? invoice.valor),
    paid:Number.isSafeInteger(paid) && paid>=0 ? finance.money(paid) : ''
   }];
  }).sort((a,b)=>compareNames.compare(a.name,b.name)||a.referenceDate.localeCompare(b.referenceDate));
 }

 const headings = ['Aluno','Matrícula','Parcela','Vencimento de referência','Data do pagamento','Forma de pagamento','Valor da parcela','Valor pago registrado'];
 const cells = row => [row.name,row.enrollment,row.installment,finance.dateBR(row.referenceDate,''),finance.dateBR(row.paymentDate,''),row.method,row.nominal,row.paid];
 function csv(rows) {
  const escape = value => {
   const text = clean(value);
   const safe = /^[=+\-@\t\r\n]/.test(text) ? "'"+text : text;
   return '"'+safe.replaceAll('"','""')+'"';
  };
  return '\uFEFF'+[headings,...rows.map(cells)].map(row=>row.map(escape).join(';')).join('\r\n');
 }

 const get = id => document.getElementById('se7-monthly-payments-'+id);
 let visibleRows = [];
 function render(invoices, students, message = '') {
  const month = get('month');
  if (!month) return;
  if (!month.value) month.value = finance.dateISO(new Date()).slice(0,7);
  visibleRows = message ? [] : rowsForMonth(invoices,students,month.value);
  const body = get('body');
  body.replaceChildren();
  for (const row of visibleRows) {
   const tr = document.createElement('tr');
   cells(row).forEach((value,index) => {
    const td = document.createElement('td');
    td.dataset.label = headings[index];
    td.textContent = value || '—';
    tr.append(td);
   });
   body.append(tr);
  }
  const count = new Set(visibleRows.map(row=>row.studentId).filter(Boolean)).size;
  const entries = visibleRows.length;
  get('status').textContent = message || (entries
   ? entries+' '+(entries===1?'parcela paga':'parcelas pagas')+' · '+count+' '+(count===1?'aluno identificado':'alunos identificados')
   : 'Nenhuma parcela paga para este mês de referência.');
  get('table').hidden = !entries;
  get('csv').disabled = !entries;
 }
 function download() {
  if (!visibleRows.length) return;
  const url = URL.createObjectURL(new Blob([csv(visibleRows)],{type:'text/csv;charset=utf-8'}));
  const link = document.createElement('a');
  link.href = url;
  link.download = 'pagamentos-'+get('month').value+'.csv';
  link.click();
  setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 window.SE7MonthlyPayments = {render,download,rowsForMonth,csv};
})();
