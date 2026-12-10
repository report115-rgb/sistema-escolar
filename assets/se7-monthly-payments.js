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
  get('pdf').disabled = !entries;
 }
 let version = 0;
 async function preview(institution) {
  if (!visibleRows.length || get('preview').open) return;
  const month = get('month').value;
  const rows = visibleRows;
  const token = ++version;
  const dialog = get('preview');
  const status = get('preview-status');
  const download = get('download');
  const previous = get('prev'), next = get('next');
  const canvas = get('page');
  let url, task;
  download.hidden = canvas.hidden = true;
  download.removeAttribute('href');
  previous.disabled = next.disabled = true;
  status.textContent = 'Preparando PDF…';
  const active = () => token === version && dialog.open;
  dialog.addEventListener('close', () => {
   if (token === version) {
    version++;
    previous.onclick = next.onclick = null;
   }
   if (url) URL.revokeObjectURL(url);
   if (task) void task.destroy().catch(()=>{});
  }, {once:true});
  abrirJanelaFaturas(dialog.id);
  try {
   const {createWriter} = await import('/assets/se7-document-design.js');
   const writer = await createWriter({
    name:institution.name, razao:institution.razaoSocial, cnpj:institution.cnpj, end:institution.address,
    stateRegistration:institution.inscricaoEstadual, municipalRegistration:institution.inscricaoMunicipal
   },{completeInstitutionHeader:true,label:'SETOR FINANCEIRO'});
   writer.heading('RELATÓRIO MENSAL DE PAGAMENTOS');
   writer.fields([['Mês de referência',month.split('-').reverse().join('/')],
    ['Emitido em',finance.dateBR(new Date())],['Parcelas pagas',String(rows.length)]]);
   writer.table(['Aluno / Matrícula','Parcela','Vencimento de referência','Pagamento','Forma de pagamento','Valor da parcela','Valor pago registrado'],
    rows.map(row => [[row.name,row.enrollment].filter(Boolean).join(' · '),...cells(row).slice(2)].map(value=>value||'—')),
    [100,123,54,54,58,65,69]);
   const pdf = await writer.finish();
   if (!active()) return;
   url = URL.createObjectURL(pdf);
   download.href = url;
   download.download = 'pagamentos-'+month+'.pdf';
   download.hidden = false;
   const viewer = await import('/assets/pdfjs/pdf.min.mjs');
   if (!active()) return;
   viewer.GlobalWorkerOptions.workerSrc = '/assets/pdfjs/pdf.worker.min.mjs';
   task = viewer.getDocument({url,useWasm:false,isEvalSupported:false});
   const documentPdf = await task.promise;
   async function show(pageNumber) {
    previous.disabled = next.disabled = true;
    try {
     const page = await documentPdf.getPage(pageNumber);
     if (!active()) return;
     const viewport = page.getViewport({scale:1.7});
     canvas.width = Math.ceil(viewport.width);
     canvas.height = Math.ceil(viewport.height);
     await page.render({canvas,viewport}).promise;
     if (!active()) return;
     canvas.hidden = false;
     status.textContent = 'Página '+pageNumber+' de '+documentPdf.numPages;
     previous.onclick = () => void show(pageNumber-1);
     next.onclick = () => void show(pageNumber+1);
     previous.disabled = pageNumber <= 1;
     next.disabled = pageNumber >= documentPdf.numPages;
    } catch {
     if (active()) status.textContent = 'Prévia indisponível. Use Baixar PDF para abrir o relatório.';
    }
   }
   await show(1);
  } catch {
   if (active()) status.textContent = url ? 'Prévia indisponível. Use Baixar PDF para abrir o relatório.'
    : 'Não foi possível gerar o PDF. Feche a janela e tente novamente.';
  }
 }
 window.SE7MonthlyPayments = {render,preview,rowsForMonth};
})();
