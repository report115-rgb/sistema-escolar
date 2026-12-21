import test from 'node:test';
import assert from 'node:assert/strict';
import {financeFixture,masterUser,financeUser} from './finance-fixture.mjs';
import {consultantAction,consultantPreview,consultantCatalog,enrollmentReferral,writeReferral,recordReferralPayment,requestConsultantAccess} from '../server/eja-consultants.mjs';
import {contractFor,settings} from '../server/eja-policy.mjs';

const consultant={uid:'consultor_a',role:'consultor',profile:{pix:'test@example.test'}};
const other={...consultant,uid:'consultor_b'};
const at='2026-12-02T12:00:00.000Z';
async function setup(mode='boleto'){
 const db=financeFixture();
 db.data.set('se7EjaConsultants/'+consultant.uid,{name:'Consultor A',active:true,pix:'test@example.test'});
 db.data.set('se7EjaConsultants/'+other.uid,{name:'Consultor B',active:false,email:'hidden@example.test'});
 await db.runTransaction(async tx=>{
  const data=await enrollmentReferral(db,tx,{enrollmentSource:'consultant',consultantId:consultant.uid},true);
  writeReferral(tx,db,'student-a',data,'Aluno A',at,mode);
 });
 return db;
}
const call=(db,u,action,data={})=>consultantAction(db,{action:'eja-consultant-'+action,...data},u);
const payment=(db,term,paid,mode='boleto',billingType='BOLETO',position=1)=>db.runTransaction(async tx=>{
 const doc=await tx.get(db.collection('se7EjaReferrals').doc('student-a'));
 recordReferralPayment(tx,doc,{term,position},paid,{billingType},mode);
});

test('catálogo público só expõe ID e nome ativo; escopo e modalidade são validados',async()=>{
 const db=await setup();
 assert.deepEqual(await consultantCatalog(db),[{id:consultant.uid,name:'Consultor A'}]);
 await assert.rejects(db.runTransaction(tx=>enrollmentReferral(db,tx,{enrollmentSource:'consultant',consultantId:other.uid},true)),{status:409});
 assert.deepEqual(await db.runTransaction(tx=>enrollmentReferral(db,tx,{enrollmentSource:'consultant',consultantId:consultant.uid},false)),{});
 assert.deepEqual((await call(db,other,'dashboard')).rows,[]);
 await assert.rejects(call(db,consultant,'requests'),{status:403});
 await assert.rejects(call(db,financeUser,'list'),{status:403});
});

test('boleto libera R$ 100 por confirmação, com reserva, repetição e repasse idempotentes',async()=>{
 const db=await setup();
 const first={ids:['student-a'],requestId:'one',expectedCents:10000};
 await assert.rejects(call(db,consultant,'request',first),{status:409});
 await payment(db,1,true);
 await payment(db,1,true);
 assert.equal((await call(db,consultant,'dashboard')).rows[0].status,'1ª parcela paga');
 await assert.rejects(call(db,other,'request',first),{status:403});
 const one=await call(db,consultant,'request',first);
 assert.equal(one.cents,10000);
 assert.deepEqual(await call(db,consultant,'request',first),one);
 await assert.rejects(call(db,consultant,'request',{...first,requestId:'duplicate'}),{status:409});
 await payment(db,2,true);
 await assert.rejects(call(db,consultant,'request',{all:true,requestId:'all',expectedCents:20000}),{status:409});
 const two=await call(db,consultant,'request',{all:true,requestId:'all',expectedCents:10000});
 assert.equal(two.cents,10000);
 assert.equal((await call(db,consultant,'dashboard')).rows[0].status,'2 parcelas pagas');
 await assert.rejects(call(db,consultant,'payout-save',{id:one.id,receipt:'ABC'}),{status:403});
 assert.deepEqual(await call(db,financeUser,'payout-save',{id:one.id,paymentDate:'2026-12-02'}),{ok:true});
 assert.deepEqual(await call(db,financeUser,'payout-save',{id:one.id,paymentDate:'2026-12-02'}),{ok:true});
 await payment(db,2,false);
 await assert.rejects(call(db,financeUser,'payout-save',{id:two.id,paymentDate:'2026-12-02'}),{status:409});
 await call(db,masterUser,'request-cancel',{id:two.id});
 assert.equal(db.data.get('se7EjaReferrals/student-a').allocations[2],undefined);
});

test('Pix e cartão liberam R$ 200 uma vez e taxas de reagendamento ficam fora',async()=>{
 const cfg=settings({active:true,cashCents:100000,installmentCents:120000});
 const contract=contractFor({paymentMode:'cash',cashPaymentType:'PIX',pricingRevision:0},cfg,new Date(at));
 assert.equal(contract.cashPaymentType,'PIX');
 for(const [mode,type,method] of [['pix','PIX','Pix'],['card','CREDIT_CARD','Cartão']]){
  const db=await setup(mode);
  await payment(db,3,true,mode,type);
  await payment(db,1,true,mode,type,2);
  assert.equal((await call(db,consultant,'dashboard')).rows[0].earnings[0].paid,false);
  await payment(db,1,true,mode,type);
  const row=(await call(db,consultant,'dashboard')).rows[0];
  assert.equal(row.method,method);
  assert.equal(row.status,'Pagamento confirmado');
  assert.equal((await call(db,consultant,'request',{all:true,requestId:'all',expectedCents:20000})).cents,20000);
 }
});

test('sincronização Asaas atualiza a comissão da matrícula vinculada na mesma transação',async()=>{
 const {syncPayment}=await import('../server/eja-billing.mjs');
 const db=await setup();
 // The shared fixture's transaction set has no merge option. Model it for the billing workflow.
 const transaction=db.runTransaction;
 db.runTransaction=work=>transaction(tx=>work({...tx,set:(ref,value,options)=>options?.merge?tx.update(ref,value):tx.set(ref,value)}));
 db.data.set('students/student-a',{fullname:'Aluno A',poloId:'p',consultantId:consultant.uid});
 db.data.set('se7EjaContracts/student-a',{paymentMode:'boleto',paymentState:'pending'});
 db.data.set('financeLogs/invoice-a',{amount:600,date:'2026-12-04'});
 db.data.set('se7EjaPaymentLinks/pay-a',{studentId:'student-a',invoiceId:'invoice-a',term:1,position:1,customerId:'customer-a'});
 const provider={id:'pay-a',customer:'customer-a',value:600,dueDate:'2026-12-04',billingType:'BOLETO',status:'RECEIVED'};
 assert.equal(await syncPayment(db,'pay-a',provider,10),true);
 assert.equal(db.data.get('financeLogs/invoice-a').status,'PAGO');
 assert.equal((await call(db,consultant,'dashboard')).rows[0].earnings[0].paid,true);
 await syncPayment(db,'pay-a',{...provider,status:'REFUNDED'},11);
 await syncPayment(db,'pay-a',provider,10);
 assert.equal((await call(db,consultant,'dashboard')).rows[0].earnings[0].paid,false);
});

test('primeiro acesso só expõe o consultor depois da aprovação do Master',async()=>{
 const db=financeFixture();
 const runTransaction=db.runTransaction;
 db.runTransaction=work=>runTransaction(tx=>{
  const result=work(tx);
  assert.ok(result instanceof Promise,'O callback da transação deve retornar uma Promise');
  return result;
 });
 let uid;
 const auth={async createUser(account){uid=account.uid;assert.equal(account.email,'consultor@example.test');}};
 const input={role:'consultor',name:'Consultor Exemplo',email:'Consultor@example.test',password:'senha-teste',cpf:'529.982.247-25',birthDate:'1990-06-15',address:{cep:'68780-000',street:'Rua Exemplo',number:'15',city:'Vigia',state:'PA'}};
 await assert.rejects(requestConsultantAccess(db,auth,{...input,role:'master'}),{status:400});
 await assert.rejects(requestConsultantAccess(db,auth,{...input,birthDate:'1990-02-30'}),{status:400});
 await assert.rejects(requestConsultantAccess(db,auth,{...input,address:{...input.address,number:''}}),{status:400});
 await requestConsultantAccess(db,auth,input);
 const account=db.data.get('se7EjaConsultants/'+uid);
 assert.equal(account.accessState,'pending');
 assert.equal(account.active,false);
 assert.equal(account.cpf,'52998224725');
 assert.equal(account.address,'Rua Exemplo, 15 · Vigia/PA · CEP 68780-000');
 assert.equal(account.birthDate,input.birthDate);
 assert.deepEqual(account.addressDetails,{...input.address,cep:'68780000',district:''});
 assert.equal(Object.hasOwn(account,'password'),false);
 assert.deepEqual(await consultantCatalog(db),[]);
 assert.deepEqual((await call(db,masterUser,'list')).rows,[]);
 await assert.rejects(call(db,financeUser,'access-pending'),{status:403});
 const pending=(await call(db,masterUser,'access-pending')).rows[0];
 assert.equal(pending.id,uid);
 assert.equal(pending.cpf,'52998224725');
 assert.equal(pending.address,account.address);
 assert.equal(pending.birthDate,input.birthDate);
 await assert.rejects(call(db,masterUser,'state',{id:uid,active:true}),{status:409});
 await call(db,masterUser,'access-approve',{id:uid});
 assert.deepEqual(await consultantCatalog(db),[{id:uid,name:'Consultor Exemplo'}]);
 assert.deepEqual((await call(db,masterUser,'access-pending')).rows,[]);
 await assert.rejects(call(db,masterUser,'access-reject',{id:uid}),{status:409});
 await requestConsultantAccess(db,auth,input);
 await call(db,masterUser,'access-reject',{id:uid});
 assert.equal(db.data.get('se7EjaConsultants/'+uid).active,false);
 assert.equal((await consultantCatalog(db)).length,1);
 await assert.rejects(call(db,masterUser,'access-approve',{id:uid}),{status:409});
});

test('lista do Master inclui dados dos consultores ativos e inativos',async()=>{
 const db=financeFixture();
 let uid;
 const auth={async createUser(account){uid=account.uid;}};
 const form={role:'consultor',name:'Consultor Exemplo',email:'consultor@example.test',
  password:'senha-inicial',cpf:'529.982.247-25',birthDate:'1990-06-15',address:{cep:'68780-000',street:'Rua Exemplo',number:'15',district:'Centro',city:'Vigia',state:'PA'}};
 await requestConsultantAccess(db,auth,form);
 await call(db,masterUser,'access-approve',{id:uid});
 await assert.rejects(call(db,financeUser,'list'),{status:403});
 const row={id:uid,name:form.name,email:form.email,cpf:'52998224725',address:'Rua Exemplo, 15 · Centro · Vigia/PA · CEP 68780-000',birthDate:form.birthDate,active:true};
 assert.deepEqual((await call(db,masterUser,'list')).rows,[row]);
 assert.deepEqual(await consultantCatalog(db),[{id:uid,name:form.name}]);
 await call(db,masterUser,'state',{id:uid,active:false});
 assert.deepEqual((await call(db,masterUser,'list')).rows,[{...row,active:false}]);
 assert.deepEqual(await consultantCatalog(db),[]);
 await call(db,masterUser,'state',{id:uid,active:true});
 assert.deepEqual((await call(db,masterUser,'list')).rows,[row]);
});

test('somente o Master opera funções permitidas de um consultor ativo',async()=>{
 const db=await setup();
 const preview=(user,operation='dashboard',consultantId=consultant.uid)=>
  consultantPreview(db,{operation,consultantId},user);
 await assert.rejects(preview(financeUser),{status:403});
 await assert.rejects(preview(consultant),{status:403});
 await assert.rejects(preview(masterUser,'dashboard',other.uid),{status:404});
 await assert.rejects(preview(masterUser,'payout-save'),{status:400});
 const own=await call(db,consultant,'dashboard');
 assert.deepEqual(await preview(masterUser),{...own,name:'Consultor A',photo:'',email:''});
 db.data.set('se7EjaConsultantArtwork/published',{title:'Publicado',published:true,createdAt:at});
 db.data.set('se7EjaConsultantArtwork/draft',{title:'Rascunho',published:false,createdAt:at});
 assert.deepEqual((await preview(masterUser,'artwork-list')).rows.map(row=>row.id),['published']);
 await assert.rejects(consultantPreview(db,{operation:'artwork-get',consultantId:consultant.uid,id:'draft'},masterUser),{status:404});
});

test('avisos mostram só matrículas indicadas pelo próprio consultor e foto só pode ser editada pelo titular',async()=>{
 const db=await setup();
 db.data.set('se7EjaReferrals/student-b',{consultantId:other.uid,at,name:'Aluno B'});
 assert.deepEqual(await call(db,consultant,'alerts'),{rows:[{id:'student-a',name:'Aluno A',at}]});
 await assert.rejects(call(db,masterUser,'alerts'),{status:403});
 await assert.rejects(call(db,masterUser,'photo-save',{photo:''}),{status:403});
 await assert.rejects(call(db,consultant,'photo-save',{photo:'invalid'}),{status:400});
 await assert.rejects(call(db,other,'photo-save',{photo:''}),{status:403});
 const photo='data:image/jpeg;base64,'+Buffer.from([255,216,255,217]).toString('base64');
 await call(db,consultant,'photo-save',{photo,uid:other.uid});
 assert.equal(db.data.get('se7EjaConsultants/'+consultant.uid).photo,photo);
 assert.equal(db.data.get('se7EjaConsultants/'+other.uid).photo,undefined);
 await call(db,consultant,'photo-save',{photo:''});
 assert.equal(db.data.get('se7EjaConsultants/'+consultant.uid).photo,'');
});

test('Master altera foto e Pix, e solicita repasse em nome do consultor com autoria preservada',async()=>{
 const db=await setup();
 const operate=(operation,data={})=>consultantPreview(db,{...data,operation,consultantId:consultant.uid},masterUser);
 const photo='data:image/jpeg;base64,'+Buffer.from([255,216,255,217]).toString('base64');
 await operate('photo-save',{photo});
 await operate('pix-save',{pix:'nova@example.test'});
 assert.equal((await operate('dashboard')).photo,photo);
 assert.equal((await operate('dashboard')).pix,'nova@example.test');
 assert.equal(db.data.get('se7EjaConsultants/'+other.uid).pix,undefined);
 await payment(db,1,true);
 const req=await operate('request',{ids:['student-a'],expectedCents:10000,requestId:'master-request'});
 const saved=db.data.get('se7EjaCommissionRequests/'+req.id);
 assert.equal(saved.consultantId,consultant.uid);
 assert.equal(saved.requestedBy,masterUser.uid);
 assert.equal(saved.state,'requested');
 assert.equal(saved.pix,'nova@example.test');
 assert.deepEqual((await call(db,consultant,'dashboard')).requests.map(row=>row.id),[req.id]);
 await assert.rejects(operate('request',{ids:['student-a'],expectedCents:10000,requestId:'duplicate'}),{status:409});
});

test('dados pessoais podem ser atualizados pelo titular ou Master sem alterar e-mail de acesso',async()=>{
 const db=await setup();
 const profileKey='se7EjaConsultants/'+consultant.uid;
 db.data.set(profileKey,{...db.data.get(profileKey),email:'original@example.test',address:'Endereço anterior'});
 const data={name:'Consultora Atualizada',email:'outro@example.test',uid:other.uid,cpf:'529.982.247-25',birthDate:'1990-06-15',phone:'(91) 99999-0000',address:{cep:'68780-000',street:'Rua Exemplo',number:'15',district:'Centro',city:'Vigia',state:'PA'}};
 assert.equal((await call(db,consultant,'personal-get')).address,'Endereço anterior');
 await assert.rejects(call(db,financeUser,'personal-get'),{status:403});
 await assert.rejects(call(db,consultant,'personal-save',{...data,cpf:'invalido'}),{status:400});
 const own=await call(db,consultant,'personal-save',data);
 assert.equal(own.email,'original@example.test');
 assert.equal(own.cpf,'52998224725');
 assert.equal(own.addressDetails.cep,'68780000');
 assert.equal(db.data.get('se7EjaConsultants/'+other.uid).name,'Consultor B');
 const updated=await consultantPreview(db,{...data,consultantId:consultant.uid,operation:'personal-save',name:'Consultora Revisada'},masterUser);
 assert.equal(updated.name,'Consultora Revisada');
 assert.equal(updated.email,'original@example.test');
 assert.equal((await call(db,consultant,'personal-get')).name,'Consultora Revisada');
});

test('Dados pessoais recupera Pix antigo e guarda seu tipo sem alterar repasses já criados',async()=>{
 const db=await setup();
 const operate=(operation,data={})=>consultantPreview(db,{...data,operation,consultantId:consultant.uid},masterUser);
 const initial=await operate('personal-get');
 assert.equal(initial.pix,'test@example.test');
 assert.equal(initial.pixType,'');
 const data={name:initial.name,phone:'',cpf:'',birthDate:'',address:{},pix:initial.pix};
 await assert.rejects(operate('personal-save',{...data,pix:'nova@example.test',pixType:''}),{status:400});
 await assert.rejects(operate('personal-save',{...data,pixType:'unknown'}),{status:400});
 await payment(db,1,true);
 const previous=await call(db,consultant,'request',{all:true,expectedCents:10000,requestId:'before-typed-pix'});
 const updated=await operate('personal-save',{...data,pix:'nova@example.test',pixType:'email'});
 assert.equal(updated.pix,'nova@example.test');
 assert.equal(updated.pixType,'email');
 assert.equal(db.data.get('se7EjaCommissionRequests/'+previous.id).pix,initial.pix);
 assert.equal((await call(db,consultant,'personal-get')).pixType,'email');
});

test('bônus conta grupos de dez pagamentos integrais e entra no saldo total uma vez',async()=>{
 const db=await setup();
 const dashboard=()=>call(db,consultant,'dashboard');
 const referralKey=id=>'se7EjaReferrals/'+id;
 const put=(id,mode,payments,allocations={})=>db.data.set(referralKey(id),{consultantId:consultant.uid,name:id,mode,payments,allocations,at});
 const paid={paid:true},notPaid={paid:false};
 for(let i=0;i<9;i++)put('pix-'+i,'pix',{1:paid},{1:'already-paid'});
 put('student-a','boleto',{1:paid,2:notPaid},{1:'already-paid',2:'already-paid'});
 assert.equal((await dashboard()).bonus.fullyPaid,9);
 assert.equal((await dashboard()).bonus.availableCents,0);
 put('student-a','boleto',{1:paid,2:paid},{1:'already-paid',2:'already-paid'});
 assert.equal((await dashboard()).bonus.availableCents,50000);
 const args={all:true,expectedCents:50000,requestId:'first-bonus'};
 const request=await call(db,consultant,'request',args);
 assert.equal(request.cents,50000);
 assert.equal(db.data.get('se7EjaCommissionRequests/'+request.id).bonusGroups,1);
 assert.deepEqual(await call(db,consultant,'request',args),request);
 assert.equal((await dashboard()).bonus.availableCents,0);
 await assert.rejects(call(db,consultant,'request',{...args,requestId:'duplicate-bonus'}),{status:409});

 put('student-a','boleto',{1:paid,2:notPaid},{1:'already-paid',2:'already-paid'});
 await assert.rejects(call(db,financeUser,'payout-save',{id:request.id,paymentDate:'2026-12-02'}),{status:409});
 await call(db,financeUser,'request-cancel',{id:request.id});
 put('student-a','boleto',{1:paid,2:paid},{1:'already-paid',2:'already-paid'});
 assert.equal((await dashboard()).bonus.availableCents,50000);
 const replacement=await call(db,consultant,'request',{...args,requestId:'replacement-bonus'});
 await call(db,financeUser,'payout-save',{id:replacement.id,paymentDate:'2026-12-02'});
 assert.equal((await dashboard()).bonus.availableCents,0);
 for(let i=9;i<19;i++)put('pix-'+i,'pix',{1:paid},{1:'already-paid'});
 assert.equal((await dashboard()).bonus.fullyPaid,20);
 assert.equal((await dashboard()).bonus.availableCents,50000);
});

test('bônus de cartão parcelado só conta depois da segunda parcela confirmada',async()=>{
 const db=await setup('card');
 await payment(db,1,true,'card','CREDIT_CARD');
 db.data.set('se7EjaContracts/student-a',{cardInstallments:2});
 const counts=async()=> (await call(db,consultant,'dashboard')).bonus.fullyPaid;
 assert.equal(await counts(),0);
 const key='financeLogs/eja_student-a_1_card_2';
 db.data.set(key,{status:'PAGO'});
 assert.equal(await counts(),1);
 db.data.set(key,{status:'PAGO',ejaPaymentConfirmed:false});
 assert.equal(await counts(),0);
 db.data.set('se7EjaContracts/student-a',{cardInstallments:1});
 assert.equal(await counts(),1);
});

test('dez matrículas pagas rendem R$ 2.000 em comissões mais R$ 500 no repasse total',async()=>{
 const db=await setup();
 db.data.delete('se7EjaReferrals/student-a');
 for(let i=0;i<10;i++){
  const id='enrollment-'+i;
  db.data.set('se7EjaReferrals/'+id,{consultantId:consultant.uid,name:id,at,mode:'pix',payments:{1:{paid:true}},allocations:{}});
 }
 const selected={ids:['enrollment-0'],requestId:'selected',expectedCents:20000};
 await assert.rejects(call(db,consultant,'request',{...selected,expectedCents:70000}),{status:409});
 const request=await call(db,consultant,'request',{all:true,requestId:'total',expectedCents:250000});
 assert.equal(request.cents,250000);
 assert.equal(db.data.get('se7EjaCommissionRequests/'+request.id).bonusCents,50000);
});

test('funcionário solicita com a mesma conta, recebe perfil separado só após aprovação e não duplica o vínculo',async()=>{
 const db=financeFixture();
 const employee={uid:'secretaria-1',role:'secretaria'};
 const auth={
  async createUser(){throw Object.assign(Error('duplicate email'),{code:'auth/email-already-exists'});},
  async deleteUser(){assert.fail('A conta original do funcionário precisa ser preservada');}
 };
 const authenticate=async(email,secret)=>email==='secretaria@example.test'&&secret==='senha-atual'?employee:null;
 const data={role:'consultor',name:'Secretária Exemplo',email:'secretaria@example.test',password:'senha-atual',
  cpf:'529.982.247-25',birthDate:'1990-06-15',address:{cep:'68780-000',street:'Rua Exemplo',number:'15',city:'Vigia',state:'PA'}};
 const {approvedLinkedConsultant}=await import('../server/eja-consultants.mjs');
 await assert.rejects(requestConsultantAccess(db,auth,{...data,password:'senha-errada'},authenticate),{status:409});
 const {requestId}=await requestConsultantAccess(db,auth,data,authenticate);
 assert.notEqual(requestId,employee.uid);
 assert.deepEqual(await requestConsultantAccess(db,auth,data,authenticate),{ok:true,requestId});
 assert.equal(await approvedLinkedConsultant(db,employee),null);
 assert.deepEqual((await call(db,masterUser,'access-pending')).rows.map(row=>row.id),[requestId]);
 await call(db,masterUser,'access-approve',{id:requestId});
 assert.equal(await approvedLinkedConsultant(db,employee),requestId);
 assert.equal(await approvedLinkedConsultant(db,{...employee,uid:'secretaria-2'}),null);
 assert.equal(await approvedLinkedConsultant(db,{...employee,role:'aluno'}),null);
 await assert.rejects(call(db,employee,'dashboard'),{status:403});
 await call(db,masterUser,'state',{id:requestId,active:false});
 assert.equal(await approvedLinkedConsultant(db,employee),null);
});

test('indicações mostram somente data e valor efetivamente registrados nas parcelas pagas',async()=>{
 const db=await setup();
 await payment(db,1,true);
 await payment(db,2,true);
 db.data.set('financeLogs/eja_student-a_1',{studentId:'student-a',ejaPaymentConfirmed:true,dataPagamento:'2026-12-04',asaasPaidValueCents:60000,amount:700});
 db.data.set('financeLogs/eja_student-a_2',{studentId:'student-a',ejaPaymentConfirmed:true,dataPagamento:'2026-12-10T15:40:00Z',asaasPaidValueCents:70100,amount:700});
 const row=(await call(db,consultant,'dashboard')).rows[0];
 assert.equal(row.paidCents,130100);
 assert.equal(row.paymentAt,'2026-12-10T15:40:00Z');
 await payment(db,2,false);
 const remaining=(await call(db,consultant,'dashboard')).rows[0];
 assert.equal(remaining.paidCents,60000);
 assert.equal(remaining.paymentAt,'2026-12-04');
});


test('registra data e comprovante no repasse e restringe download ao titular e à gestão',async()=>{
 const db=await setup('cash');
 await payment(db,1,true,'cash','PIX');
 const {id}=await call(db,consultant,'request',{all:true,requestId:'proof',expectedCents:20000});
 const file={name:'pix.pdf',mime:'application/pdf',base64:Buffer.from('%PDF-1.7 synthetic').toString('base64')};
 await assert.rejects(call(db,masterUser,'payout-save',{id,file}),{status:400});
 await assert.rejects(call(db,masterUser,'payout-save',{id,paymentDate:'2099-01-01',file}),{status:400});
 await assert.rejects(call(db,masterUser,'payout-save',{id,paymentDate:'2026-12-02',file:{...file,mime:'image/jpeg'}}),{status:400});
 await call(db,masterUser,'payout-save',{id,paymentDate:'2026-12-02',file});
 await call(db,masterUser,'payout-save',{id,paymentDate:'2026-12-03'});
 const {requests}=await call(db,consultant,'dashboard');
 assert.equal(requests[0].paymentDate,'2026-12-02');
 assert.equal(requests[0].hasReceipt,true);
 assert.equal(JSON.stringify(requests).includes(file.base64),false);
 assert.deepEqual(await call(db,consultant,'payout-receipt-get',{id}),file);
 assert.deepEqual(await call(db,financeUser,'payout-receipt-get',{id}),file);
 await assert.rejects(call(db,other,'payout-receipt-get',{id}),{status:404});
});

test('aviso do repasse pago busca o telefone atual e informa data, hora e comprovante',async()=>{
 const db=await setup('cash');
 await payment(db,1,true,'cash','PIX');
 const {id}=await call(db,consultant,'request',{all:true,requestId:'whatsapp',expectedCents:20000});
 await assert.rejects(call(db,financeUser,'payout-whatsapp',{id}),{status:409});
 await assert.rejects(call(db,financeUser,'payout-whatsapp',{id:'missing'}),{status:404});
 const file={name:'pix.pdf',mime:'application/pdf',base64:Buffer.from('%PDF-1.7 synthetic').toString('base64')};
 await call(db,masterUser,'payout-save',{id,paymentDate:'2026-12-02',file});
 await db.collection('se7EjaConsultants').doc(consultant.uid).update({phone:'(91) 98765-4321'});
 const writes=db.writes.length;
 const {number,message}=await call(db,financeUser,'payout-whatsapp',{id,phone:'11911111111',message:'texto externo'});
 assert.equal(number,'5591987654321');
 assert.match(message,/^\*Mensagem automática[^\n]+\*\nAviso de pagamento • \d{2}\/\d{2}\/\d{4}[^\n]*\d{2}:\d{2}/);
 assert.match(message,/R\$\s*200,00 foi pago em 02\/12\/2026/);
 assert.match(message,/comprovante já está disponível no seu ambiente de consultor/i);
 assert.doesNotMatch(message,/texto externo|test@example\.test/);
 assert.equal(db.writes.length,writes);
 await assert.rejects(call(db,consultant,'payout-whatsapp',{id}),{status:403});
});

test('aviso de repasse antigo funciona sem telefone ou anexo',async()=>{
 const db=await setup();
 const id='historico';
 db.data.set('se7EjaCommissionRequests/'+id,{
  state:'paid',consultantId:consultant.uid,consultantName:'Consultor A',cents:10000,paidAt:at
 });
 const {number,message}=await call(db,masterUser,'payout-whatsapp',{id});
 assert.equal(number,'');
 assert.match(message,/foi pago em 02\/12\/2026/);
 assert.match(message,/histórico de repasses/);
 assert.doesNotMatch(message,/comprovante/i);
 await db.collection('se7EjaConsultants').doc(consultant.uid).update({phone:'+55 (91) 98765-4321'});
 assert.equal((await call(db,masterUser,'payout-whatsapp',{id})).number,'5591987654321');
 await db.collection('se7EjaConsultants').doc(consultant.uid).update({phone:'12345'});
 assert.equal((await call(db,masterUser,'payout-whatsapp',{id})).number,'');
});

test('PDF de boleto usa a cobrança existente e fica restrito à indicação',async t=>{
 const db=await setup();
 const studentId='student-a',invoiceId='eja_student-a_1',paymentId='pay_consultor';
 const invoice={studentId,ejaManaged:true,ejaTerm:1,amount:750,date:'2026-12-20',
  status:'PENDENTE',asaasStatus:'PENDING',asaasPaymentId:paymentId};
 db.data.set('financeLogs/'+invoiceId,invoice);
 db.data.set('financeLogs/eja_student-a_2',{studentId,ejaManaged:true,ejaTerm:2,amount:750,date:'',
  status:'AGUARDANDO CONCLUSÃO DA PROVA'});
 db.data.set('se7AsaasInvoices/'+invoiceId,{studentId,invoiceId,customerId:'cus_aluno',
  state:'linked',paymentId});
 db.data.set('se7EjaConsultants/'+other.uid,{active:true});
 const dashboard=await call(db,consultant,'dashboard');
 assert.deepEqual(dashboard.rows[0].boletos,[{term:1,amountCents:75000,dueDate:'2026-12-20'}]);
 assert.deepEqual((await call(db,other,'dashboard')).rows,[]);
 assert.equal(JSON.stringify(dashboard).includes(paymentId),false);

 const url='https://www.asaas.com/b/pdf/boleto-teste';
 let payment={id:paymentId,customer:'cus_aluno',billingType:'BOLETO',status:'PENDING',value:750,
  dueDate:'2026-12-20',bankSlipUrl:url};
 const envKeys=['ASAAS_ENABLED','ASAAS_API_KEY','VERCEL_ENV'];
 const previous=envKeys.map(key=>process.env[key]);
 t.after(()=>envKeys.forEach((key,index)=>{
  if(previous[index]===undefined)delete process.env[key];else process.env[key]=previous[index];
 }));
 Object.assign(process.env,{ASAAS_ENABLED:'true',ASAAS_API_KEY:'chave-ficticia',VERCEL_ENV:'production'});
 const pdf='%PDF-1.7\nBoleto de teste\n%%EOF';
 let pdfResponse=()=>new Response(pdf,{headers:{'content-type':'application/pdf'}});
 const fetch=t.mock.method(globalThis,'fetch',async (request,options)=>{
  if(request instanceof URL){
   assert.equal(request.href,url);
   assert.equal(options.redirect,'manual');
   assert.equal(options.headers.access_token,undefined);
   return pdfResponse();
  }
  assert.equal(request,'https://api.asaas.com/v3/payments/'+paymentId);
  assert.equal(options.method,'GET');
  return Response.json(payment);
 });
 const input={studentId,term:1};
 const download=(user=consultant,params=input)=>call(db,user,'boleto-get',params);
 const preview=user=>consultantPreview(db,{...input,operation:'boleto-get',consultantId:consultant.uid},user);
 await assert.rejects(download(financeUser),{status:403});
 await assert.rejects(download(other),{status:404});
 await assert.rejects(preview(consultant),{status:403});
 await assert.rejects(download(consultant,{...input,term:2}),{status:409});
 db.data.set('se7EjaConsultants/'+consultant.uid,{active:false});
 await assert.rejects(download(),{status:403});
 db.data.set('se7EjaConsultants/'+consultant.uid,{active:true});
 assert.equal(fetch.mock.callCount(),0);
 assert.deepEqual(await download(),{bankSlipUrl:url});
 assert.deepEqual(await preview(masterUser),{bankSlipUrl:url});
 const fileInput={...input,format:'pdf'};
 const expectedFile={name:'boleto-eja-parcela-1.pdf',base64:Buffer.from(pdf).toString('base64')};
 assert.deepEqual(await download(consultant,fileInput),expectedFile);
 assert.deepEqual(await consultantPreview(db,{...fileInput,operation:'boleto-get',consultantId:consultant.uid},masterUser),expectedFile);
 const completedRequests=fetch.mock.callCount();
 await assert.rejects(download(other,fileInput),{status:404});
 assert.equal(fetch.mock.callCount(),completedRequests);
 pdfResponse=()=>Response.redirect('https://example.test/fora-do-asaas');
 await assert.rejects(download(consultant,fileInput),{status:502});
 assert.equal(fetch.mock.callCount(),completedRequests+2);
 pdfResponse=()=>new Response('<html>Não é o PDF</html>');
 await assert.rejects(download(consultant,fileInput),{status:502});
 const original=payment;
 for(const change of [{status:'RECEIVED'},{deleted:true},{billingType:'PIX'},
  {customer:'outro_cliente'},{value:751},{dueDate:'2026-12-21'},
  {bankSlipUrl:'https://www.asaas.com.example/boleto'}]){
  payment={...original,...change};
  await assert.rejects(download(),{status:409});
 }
 payment={...original,status:'OVERDUE'};
 assert.deepEqual(await download(),{bankSlipUrl:url});
 db.data.set('financeLogs/'+invoiceId,{...invoice,renegotiationLock:true});
 await assert.rejects(download(),{status:409});
 assert.equal((await call(db,consultant,'dashboard')).rows[0].boletos,undefined);
 await db.collection('se7EjaReferrals').doc(studentId).update({payments:{1:{paid:true,method:'BOLETO'}}});
 db.data.set('financeLogs/'+invoiceId,{...invoice,status:'PAGO',ejaPaymentConfirmed:true});
 db.data.set('financeLogs/eja_student-a_2',{...invoice,ejaTerm:2,date:'2026-12-24',asaasPaymentId:'pay_segunda'});
 assert.deepEqual((await call(db,consultant,'dashboard')).rows[0].boletos,[
  {term:2,amountCents:75000,dueDate:'2026-12-24'}
 ]);
 await assert.rejects(download(),{status:409});
});
