import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';

const page=readFileSync(new URL('../app-aluno.html',import.meta.url),'utf8');
const submitSource=page.slice(page.indexOf('async function efetivarMatriculaOnline()'),page.indexOf('async function entrarAposMatricula()'));
const values={
 'mat-nome':'Pessoa Fictícia','mat-nasc-dia':'12','mat-nasc-mes':'05','mat-nasc-ano':'2000',
 'mat-sexo':'Feminino','mat-nacionalidade':'Brasileira','mat-cpf':'52998224725','mat-rg':'123456',
 'mat-whatsapp':'91999990000','mat-email':'','mat-cep':'68780000','mat-rua':'Rua de teste',
 'mat-numero':'12','mat-bairro':'Bairro de teste','mat-cidade':'Vigia','mat-estado':'PA',
 'mat-curso-select':'eja','mat-senha':'senha-ficticia','mat-eja-consultant':'consultora'
};

function fixture({referral='',requestError='',loginError=false}={}){
 const nodes=new Map();
 const find=id=>{
  if(!nodes.has(id))nodes.set(id,{
   value:id==='mat-eja-source'?referral:values[id]||'',
   selectedOptions:[{dataset:{ejaSingle:'true'}}],disabled:false,style:{},
   setAttribute(){},removeAttribute(){}
  });
  return nodes.get(id);
 };
 const calls=[],notices=[];
 const auth=Object.assign(()=>({
  async setPersistence(){},
  async signInWithCustomToken(){if(loginError)throw Error('Falha de autenticação');}
 }),{Auth:{Persistence:{SESSION:'session'}}});
 const context={
  document:{getElementById:find},enrollmentPartnerId:'',parceiroMatricula:'',matriculaAssistida:false,demoMatricula:false,
  alunoRecemMatriculadoTemp:null,entrarAposMatricula:async()=>{},firebase:{auth},
  mostrarAvisoMatricula(...args){notices.push(args);},avisarValidacaoMatricula(...args){notices.push(args);},
  SE7:{async api(action,data){
   calls.push({action,data});
   if(action==='signup'){
    if(requestError)throw Error(requestError);
    return {student:{code:'MAT-TESTE'},customToken:'token-ficticio'};
   }
   return {profile:{id:'aluno-teste'}};
  }}
 };
 const submit=runInNewContext(submitSource+'\nefetivarMatriculaOnline',context);
 return {submit,find,calls,notices};
}

for(const referral of ['consultant','social']){
 test('ficha envia a matrícula uma única vez com origem '+referral,async()=>{
  const {submit,find,calls,notices}=fixture({referral});
  await Promise.all([submit(),submit()]);
  assert.equal(calls.filter(call=>call.action==='signup').length,1);
  assert.equal(calls[0].data.student.enrollmentSource,referral);
  assert.equal(calls[0].data.student.consultantId,referral==='consultant'?'consultora':'');
  assert.equal(find('sucesso-mat-codigo').textContent,'MAT-TESTE');
  assert.equal(find('modal-sucesso-matricula').style.display,'flex');
  assert.equal(notices.length,0);
 });
}

test('erro no envio é exibido e permite nova tentativa',async()=>{
 const {submit,find,notices}=fixture({referral:'consultant',requestError:'Confira a forma de pagamento.'});
 await submit();
 assert.equal(notices[0][0],'Confira a forma de pagamento.');
 assert.equal(find('mat-submit').disabled,false);
});

test('falha ao abrir o portal preserva a confirmação da matrícula',async()=>{
 const {submit,find,calls}=fixture({referral:'consultant',loginError:true});
 await submit();
 await submit();
 assert.equal(calls.filter(call=>call.action==='signup').length,1);
 assert.equal(find('sucesso-mat-codigo').textContent,'MAT-TESTE');
 assert.equal(find('sucesso-mat-login').hidden,false);
 assert.equal(find('sucesso-mat-acesso-aviso').hidden,false);
});
