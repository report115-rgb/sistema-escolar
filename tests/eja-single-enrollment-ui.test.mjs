import test from 'node:test';import assert from 'node:assert/strict';import vm from 'node:vm';import {readFileSync} from 'node:fs';
test('Prova Única oculta polo e turma e restaura campos em curso presencial',()=>{
 const html=readFileSync(new URL('../index.html',import.meta.url),'utf8'),start=html.indexOf('function filterTurmasByCourse()'),end=html.indexOf('function filterTurmasByAttendanceCourse()',start);
 const parent={classList:{toggle(){}}},classBox={style:{},parentElement:parent},poloLabel={style:{}};
 const polo={value:'p',dataset:{},closest:()=>poloLabel},course={value:'u'},select={value:'',options:[],closest:()=>classBox,replaceChildren(...o){this.options=o;this.value=o[0]?.value||'';},add(o){this.options.push(o);}};
 const nodes={'input-student-course':course,'input-student-polo':polo,'input-student-class':select,'edit-student-id':{value:'s'}};
 const ctx={document:{getElementById:k=>nodes[k]},Option:class{constructor(t,v){this.textContent=t;this.value=v;}},atualizarDuracaoEjaMatriculaInterna(){},usuarioMasterAtivo:()=>true,students:[{id:'s',classId:'online'}],courses:[{id:'u',ejaMode:'prova-unica'},{id:'c'}],classes:[{id:'online',courseId:'u',code:'EJA-PU-001'},{id:'pres',courseId:'c',poloId:'p',name:'Turma'}],window:{SE7ClassFormat:{acceptsNewStudents:()=>true},SE7Polos:{studentRepairUI(){},name:()=> 'Polo'},SE7Ingress:{preview(){}}}};
 vm.runInNewContext(html.slice(start,end)+'\nfilterTurmasByCourse();',ctx);
 assert.equal(poloLabel.hidden,true);assert.equal(polo.disabled,true);assert.equal(polo.required,false);assert.equal(classBox.hidden,true);assert.equal(select.value,'online');
 course.value='c';ctx.filterTurmasByCourse();
 assert.equal(poloLabel.hidden,false);assert.equal(polo.disabled,false);assert.equal(polo.required,true);assert.equal(classBox.hidden,false);assert.equal(select.disabled,false);
});
