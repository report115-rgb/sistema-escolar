(() => {
 const finance = window.SE7Finance;
 const clean = value => String(value ?? '').trim();
 const compareNames = new Intl.Collator('pt-BR', {sensitivity:'base', numeric:true});

 const compareRows = (a,b) => compareNames.compare(a.name,b.name) || a.referenceDate.localeCompare(b.referenceDate);
 function reportForMonth(invoices, students, month, today = finance.dateISO(new Date())) {
  const paid = [], pending = [], arrearsByStudent = new Map();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return {paid,pending};
  for (const invoice of invoices) {
   const status = clean(invoice.status);
   const settled = /^PAGO(?:\s*$|\s*\()/i.test(status);
   const open = /^(?:PENDENTE|VENCID[OA]|EM ABERTO)(?:\s*$|\s*\()/i.test(status);
   if ((!settled && !open) || invoice.asaasReview || (open && invoice.renegotiationLock)) continue;
   const dueDate = [invoice.asaasReplacementDueDate,invoice.date,invoice.vencimento,invoice.dueDate]
    .map(finance.dateISO).find(Boolean);
   const referenceDate = finance.dateISO(invoice.asaasReplacementOriginalDueDate) || dueDate;
   if (!referenceDate) continue;
   const id = invoice.studentId || invoice.alunoId;
   const student = Object.hasOwn(students,id) ? students[id] : undefined;
   const name = student?.fullname || student?.name || invoice.studentName || invoice.alunoNome || invoice.nomeAluno;
   if (!id && !name) continue;
   const value = invoice.asaasPaidValueCents;
   const row = {
    studentId:id || '',
    name:name || 'Aluno sem nome no cadastro',
    enrollment:student?.code || '',
    installment:invoice.description || invoice.descricao || 'Mensalidade',
    referenceDate,
    paymentDate:finance.dateISO(invoice.dataPagamento) || finance.dateISO(invoice.paymentDate),
    method:invoice.formaPagamento || invoice.paymentMethod || '',
    nominal:finance.amountBR(invoice.amount ?? invoice.valor),
    paid:Number.isSafeInteger(value) && value>=0 ? finance.money(value) : '',
    overdue:open && Boolean(dueDate && dueDate < today)
   };
   if (id && row.overdue && referenceDate.slice(0,7) < month) {
    if (!arrearsByStudent.has(id)) arrearsByStudent.set(id,[]);
    arrearsByStudent.get(id).push(row);
   }
   if (referenceDate.startsWith(month + '-')) (settled ? paid : pending).push(row);
  }
  const grouped = new Map();
  for (const row of pending) {
   const key = row.studentId || row;
   if (!grouped.has(key)) grouped.set(key,{...row,selected:[]});
   grouped.get(key).selected.push(row);
  }
  const withArrears = row => ({...row,arrears:arrearsByStudent.get(row.studentId)||[]});
  return {paid:paid.map(withArrears).sort(compareRows),pending:[...grouped.values()].map(withArrears).sort(compareRows)};
 }

 function monthsFor(rows) {
  const months = new Map();
  for (const {referenceDate} of rows) {
   const month = referenceDate.slice(0,7);
   months.set(month,(months.get(month)||0)+1);
  }
  return [...months].sort(([a],[b])=>a.localeCompare(b)).map(([m,count])=>
   m.split('-').reverse().join('/')+(count>1?' ('+count+' parcelas)':'')).join(', ');
 }
 function observations(row) {
  const count = row.arrears.length;
  return count ? count+(count===1?' parcela anterior em atraso: ':' parcelas anteriores em atraso: ')+monthsFor(row.arrears) : '';
 }
 function pendingCells(row) {
  return [[row.name,row.enrollment].filter(Boolean).join(' · '),
   row.selected.map(item=>finance.dateBR(item.referenceDate)+' · '+item.nominal).join(' / '),
   observations(row)];
 }
 const headings = ['Aluno','Matrícula','Parcela','Vencimento de referência','Data do pagamento','Forma de pagamento','Valor da parcela','Valor pago registrado','Observações'];
 const cells = row => [row.name,row.enrollment,row.installment,finance.dateBR(row.referenceDate,''),finance.dateBR(row.paymentDate,''),row.method,row.nominal,row.paid,observations(row)];

 const get = id => document.getElementById('se7-monthly-payments-'+id);
 const pendingHeadings = ['Aluno / Matrícula','Parcelas em aberto no mês','Observações'];
 let visibleReport = {paid:[],pending:[]};

 function fillRows(body, rows, titles) {
  body.replaceChildren();
  for (const values of rows) {
   const tr = document.createElement('tr');
   values.forEach((value,index) => {
    const td = document.createElement('td');
    td.dataset.label = titles[index];
    td.textContent = value || '—';
    tr.append(td);
   });
   body.append(tr);
  }
 }
 function render(invoices, students, message = '') {
  const month = get('month');
  if (!month) return;
  if (!month.value) month.value = finance.dateISO(new Date()).slice(0,7);
  visibleReport = message ? {paid:[],pending:[]} : reportForMonth(invoices,students,month.value);
  const {paid,pending} = visibleReport;
  fillRows(get('body'),paid.map(cells),headings);
  fillRows(get('pending-body'),pending.map(pendingCells),pendingHeadings);
  const hasRows = paid.length || pending.length;
  get('status').textContent = message || (hasRows
   ? paid.length+' parcela(s) paga(s) · '+pending.reduce((total,row)=>total+row.selected.length,0)+' parcela(s) em aberto no mês'
   : 'Nenhuma parcela paga ou pendente para este mês de referência.');
  get('table').hidden = !paid.length;
  get('pending-table').hidden = !pending.length;
  get('pdf').disabled = !hasRows;
 }
 let version = 0;
 async function preview(institution) {
  if ((!visibleReport.paid.length && !visibleReport.pending.length) || get('preview').open) return;
  const month = get('month').value;
  const {paid,pending} = visibleReport;
  const token = ++version;
  const dialog = get('preview');
  const status = get('preview-status');
  const download = get('download');
  const previous = get('prev'), next = get('next');
  const canvas = get('page');
  const pageViewport = get('page-viewport');
  const zoomOut = get('zoom-out'), zoomIn = get('zoom-in'), zoomReset = get('zoom-reset');
  const zoomLevels = [75, 100, 125, 150, 200, 250];
  const fit = zoomLevels.indexOf(100);
  let url, task, zoom = fit;
  download.hidden = canvas.hidden = pageViewport.hidden = true;
  canvas.style.width = '100%';
  zoomReset.textContent = '100%';
  zoomOut.disabled = zoomIn.disabled = zoomReset.disabled = true;
  download.removeAttribute('href');
  previous.disabled = next.disabled = true;
  status.textContent = 'Preparando PDF…';
  const active = () => token === version && dialog.open;
  dialog.addEventListener('close', () => {
   if (token === version) {
    version++;
    previous.onclick = next.onclick = zoomOut.onclick = zoomIn.onclick = zoomReset.onclick = null;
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
    ['Emitido em',finance.dateBR(new Date())],['Parcelas pagas',String(paid.length)],
    ['Parcelas em aberto no mês',String(pending.reduce((total,row)=>total+row.selected.length,0))]]);
   writer.line('As observações indicam parcelas de meses anteriores vencidas e ainda em aberto na data da emissão.');
   writer.heading('PARCELAS PAGAS');
   if (paid.length) writer.table(['Aluno / Matrícula','Parcela','Vencimento de referência','Pagamento','Forma de pagamento','Valor da parcela','Valor pago registrado','Observações'],
    paid.map(row => [[row.name,row.enrollment].filter(Boolean).join(' · '),...cells(row).slice(2)].map(value=>value||'—')),
    [92,83,48,48,54,54,56,88]);
   else writer.line('Nenhuma parcela paga neste mês de referência.');
   writer.heading('ALUNOS COM PARCELAS EM ABERTO NO MÊS');
   if (pending.length) {
    writer.table(pendingHeadings,pending.map(pendingCells),[155,155,213]);
   } else writer.line('Nenhuma parcela pendente neste mês de referência.');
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
   function changeZoom(level) {
    const scale = zoomLevels[level]/zoomLevels[zoom];
    const centerX = pageViewport.scrollLeft + pageViewport.clientWidth/2;
    const centerY = pageViewport.scrollTop + pageViewport.clientHeight/2;
    zoom = level;
    canvas.style.width = zoomLevels[zoom]+'%';
    if (zoom === fit) pageViewport.scrollTo(0,Math.max(0,centerY*scale-pageViewport.clientHeight/2));
    else pageViewport.scrollTo(centerX*scale-pageViewport.clientWidth/2,centerY*scale-pageViewport.clientHeight/2);
    zoomReset.textContent = zoomLevels[zoom]+'%';
    zoomOut.disabled = zoom === 0;
    zoomIn.disabled = zoom === zoomLevels.length-1;
    zoomReset.disabled = zoom === fit;
   }
   zoomOut.onclick = () => changeZoom(zoom-1);
   zoomIn.onclick = () => changeZoom(zoom+1);
   zoomReset.onclick = () => changeZoom(fit);
   async function show(pageNumber) {
    previous.disabled = next.disabled = zoomOut.disabled = zoomIn.disabled = zoomReset.disabled = true;
    try {
     const page = await documentPdf.getPage(pageNumber);
     if (!active()) return;
     const viewport = page.getViewport({scale:3});
     canvas.width = Math.ceil(viewport.width);
     canvas.height = Math.ceil(viewport.height);
     await page.render({canvas,viewport}).promise;
     if (!active()) return;
     canvas.hidden = pageViewport.hidden = false;
     pageViewport.scrollTo(0,0);
     changeZoom(zoom);
     pageViewport.scrollTo(0,0);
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
 window.SE7MonthlyPayments = {render,preview,reportForMonth};
})();
