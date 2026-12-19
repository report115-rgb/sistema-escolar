import test from 'node:test';import assert from 'node:assert/strict';
import {resolveStudentAddress,studentAddressFields,studentAddressPatch} from '../assets/se7-student-address.js';
const expected={cep:'68000000',street:'Rua Exemplo',number:'25',district:'Centro',city:'Cidade Exemplo',state:'PA'};
const full='Rua Exemplo, nº 25, Centro - Cidade Exemplo/PA (CEP: 68000000)';
test('ficha online antiga recupera os componentes ingleses e não repete o endereço',()=>{
 const s={endereco:full,address:full,street:'Rua Exemplo',number:'25',neighborhood:'Centro',city:'Cidade Exemplo',state:'PA',cep:'68000000'};
 assert.deepEqual(resolveStudentAddress(s),expected);
 assert.equal(studentAddressFields(resolveStudentAddress(s)).address,full);
});
test('endereço histórico sem campos separados é recuperado apenas quando o formato é reconhecível',()=>{
 assert.deepEqual(resolveStudentAddress({endereco:full}),expected);
 const partial=resolveStudentAddress({endereco:'Rua Exemplo, nº 25, Centro'});
 assert.equal(partial.street,'Rua Exemplo');assert.equal(partial.number,'25');assert.equal(partial.district,'Centro');assert.equal(partial.city,'');
 const unknown=resolveStudentAddress({endereco:'Sítio próximo ao mercado, depois da ponte'});
 assert.equal(unknown.street,'Sítio próximo ao mercado, depois da ponte');assert.equal(unknown.number,'');
});
test('cadastro e edição sincronizam os campos e preservam mudanças manuais',()=>{
 const old=studentAddressFields(expected);
 assert.equal(old.endereco,'Rua Exemplo');assert.equal(old.street,'Rua Exemplo');assert.equal(old.numero,old.number);
 const edited=studentAddressPatch({endereco:'Rua Nova',numero:'31',bairro:'Novo bairro',cidade:'Outra Cidade',estado:'pa',cep:'68000100'},old);
 assert.equal(edited.street,'Rua Nova');assert.equal(edited.number,'31');assert.equal(edited.neighborhood,'Novo bairro');
 assert.equal(edited.address,'Rua Nova, nº 31, Novo bairro - Outra Cidade/PA (CEP: 68000100)');
 assert.equal(studentAddressPatch({numero:'32'},old).street,expected.street);
 assert.equal(studentAddressPatch({numero:''},old).number,'');
 assert.deepEqual(studentAddressPatch({fullname:'Nome'},old),{});
});
test('edição anterior no Matriz tem prioridade sobre aliases online antigos',()=>{
 const s={endereco:'Rua Nova',numero:'7',bairro:'Novo',cidade:'Outra',estado:'PA',...{street:'Rua Antiga',number:'2',neighborhood:'Antigo',city:'Antiga',state:'PA'}};
 assert.equal(resolveStudentAddress(s).street,'Rua Nova');assert.equal(resolveStudentAddress(s).number,'7');
});
