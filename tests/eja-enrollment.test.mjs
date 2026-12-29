import test from 'node:test';
import assert from 'node:assert/strict';
import {saveEjaEnrollment,reconcileSingleExamClass} from '../server/eja-enrollment.mjs';
import {assertTransitionBilling,reviewEjaTransition} from '../server/eja-financial-transition.mjs';

function database(seed) {
    const rows = new Map(Object.entries(seed));
    let sequence = 0;
    let queue = Promise.resolve();
    const snapshot = (path) => ({id:path.split('/').at(-1),exists:rows.has(path),data:()=>rows.get(path)});
    const query = (name, filters = []) => ({
        get: async () => query(name,filters).read(),
        doc: (id = 'new-' + ++sequence) => ({path:name+'/'+id,id,get:async()=>snapshot(name+'/'+id)}),
        where: (key, _operator, value) => query(name, [...filters, [key,value]]),
        limit: () => query(name, filters),
        read() {
            const docs = [...rows.keys()].filter(path => path.startsWith(name+'/'))
                .map(snapshot).filter(doc => filters.every(([key,value]) => doc.data()[key] === value));
            return {docs,empty:docs.length === 0};
        }
    });
    return {
        rows,
        collection: query,
        runTransaction(work) {
            const result = queue.then(async () => {
                const writes = [];
                const set = (ref, data) => writes.push(() => rows.set(ref.path, data));
                const output = await work({
                    get: async ref => {
                        assert.equal(writes.length, 0, 'Todas as leituras precedem as escritas');
                        return ref.path ? snapshot(ref.path) : ref.read();
                    },
                    set, create:set,
                    update: (ref,data) => set(ref, {...rows.get(ref.path),...data})
                });
                writes.forEach(write => write());
                return output;
            });
            queue = result.catch(() => {});
            return result;
        }
    };
}

const master = {role:'master',uid:'master'};
const newStudent = (cpf) => ({
    student:{fullname:'Aluno de teste',email:'aluno@example.test',cpf,courseId:'presencial',
        poloId:'polo',code:'MAT-TESTE',senhaAluno:'temporary'}
});
const seed = {
    'courses/presencial':{ejaMode:'modular',modularDelivery:'presencial'},
    'courses/unica':{ejaMode:'prova-unica'},
    'classes/turma':{courseId:'presencial',poloId:'polo',capacity:1},
};

test('só uma matrícula ocupa a última vaga em transações concorrentes', async () => {
    const db = database(seed);
    const results = await Promise.allSettled([
        saveEjaEnrollment(db,newStudent('52998224725'),master),
        saveEjaEnrollment(db,newStudent('11144477735'),master)
    ]);
    assert.equal(results[0].value.class.id,'turma');
    assert.equal(results[1].reason.status,409);
    assert.equal(db.rows.get('se7EjaPresentialAdmissions/turma').revision,1);
});

test('transferência só abre revisão após conseguir turma e preserva histórico e boletos', async () => {
    const db = database({...seed,
        'students/aluno':{courseId:'unica',classId:'origem',grades:{a:10}},
        'students/ocupante':{classId:'turma',status:'Ativo'},
        'se7AsaasInvoices/boleto':{studentId:'aluno',status:'PENDING'}
    });
    const payload = {...newStudent('52998224725'),studentId:'aluno',previousCourseId:'unica',transfer:true};
    await assert.rejects(saveEjaEnrollment(db,payload,master), {status:409});
    assert.equal(db.rows.has('se7EjaFinancialTransitions/aluno'),false);
    assert.equal(db.rows.get('students/aluno').courseId,'unica');
    db.rows.set('students/ocupante',{classId:'turma',status:'Cancelada'});
    await saveEjaEnrollment(db,payload,master);
    assert.equal(db.rows.get('students/aluno').classId,'turma');
    assert.deepEqual(db.rows.get('students/aluno').grades,{a:10});
    assert.equal(db.rows.get('se7AsaasInvoices/boleto').status,'PENDING');
    assert.equal(db.rows.get('se7EjaFinancialTransitions/aluno').billingAuthorized,false);
});

test('Prova Única usa a turma online existente mesmo com capacidade preenchida', async () => {
    const db = database({...seed,
        'classes/online':{courseId:'unica',code:'EJA-PU-001',capacity:1,enrollmentStatus:'closed'},
        'students/ocupante':{courseId:'unica',classId:'online',status:'Ativo'}
    });
    const body = newStudent('52998224725');
    Object.assign(body.student,{courseId:'unica',poloId:''});
    const result = await saveEjaEnrollment(db,body,master);
    assert.equal(db.rows.get('students/'+result.id).classId,'online');
    assert.equal(db.rows.get('students/'+result.id).poloId,'');
});

test('repara a matrícula existente sem alterar pagamento e mantém outros fluxos', async () => {
    const db = database({...seed,
        'classes/online':{courseId:'unica',code:'EJA-PU-001'},
        'students/aluno':{courseId:'unica',classId:'',status:'Ativo',paymentState:'paid'},
        'students/parceiro':{courseId:'unica',partnerId:'p',classId:''},
        'students/presencial':{courseId:'presencial',classId:''}
    });
    assert.deepEqual(await reconcileSingleExamClass(db,'aluno'),{classId:'online'});
    assert.equal(db.rows.get('students/aluno').paymentState,'paid');
    for (const id of ['aluno','parceiro','presencial']) {
        assert.deepEqual(await reconcileSingleExamClass(db,id),{});
    }
});

test('edita cadastro existente da Prova Única sem e-mail e preserva vínculo e pagamento', async () => {
    const db = database({...seed,
        'classes/online':{courseId:'unica',code:'EJA-PU-001'},
        'students/aluno':{courseId:'unica',classId:'online',paymentState:'paid',email:''}
    });
    const body = {...newStudent('52998224725'),studentId:'aluno',previousCourseId:'unica'};
    Object.assign(body.student,{courseId:'unica',poloId:'',email:'',fullname:'Nome atualizado'});
    await saveEjaEnrollment(db,body,master);
    const student = db.rows.get('students/aluno');
    assert.equal(student.fullname,'Nome atualizado');
    assert.equal(student.classId,'online');
    assert.equal(student.paymentState,'paid');
    await assert.rejects(saveEjaEnrollment(db,{student:body.student},master),{status:400});
});

test('edição pessoal Master da Prova Única preserva polo histórico sem exigir seleção',async()=>{
 const db=database({...seed,'classes/online':{courseId:'unica',code:'EJA-PU-001'},
 'students/aluno':{courseId:'unica',classId:'online',poloId:'historico',poloName:'Polo anterior',grades:{a:{final:10}},paymentState:'paid'}});
 const body={...newStudent('52998224725'),studentId:'aluno',previousCourseId:'unica'};
 Object.assign(body.student,{courseId:'unica',poloId:'',poloName:'',fullname:'Nome atualizado'});
 await saveEjaEnrollment(db,body,master);
 const student=db.rows.get('students/aluno');
 assert.equal(student.poloId,'historico');assert.equal(student.poloName,'Polo anterior');assert.equal(student.classId,'online');
 assert.deepEqual(student.grades,{a:{final:10}});assert.equal(student.paymentState,'paid');
});


test('revisão mostra pagamento manual, preserva lançamentos e libera outra troca sem liberar emissão',async()=>{
    const original={amount:'1.400,00',status:'PAGO',alunoId:'aluno',dataPagamento:'05/12/2026',formaPagamento:'Manual'};
    const pending={studentId:'aluno',fromCourseId:'unica',toCourseId:'presencial',status:'awaiting_review',
        billingAuthorized:false,createdAt:'2026-12-29T11:00:00.000Z',reviewNote:'Pagamento conferido'};
    const db=database({...seed,
        'classes/online':{courseId:'unica',code:'EJA-PU-001'},
        'students/aluno':{courseId:'presencial',classId:'turma',fullname:'Estudante de teste',grades:{a:10}},
        'financeLogs/manual':original,'financeLogs/alheia':{studentId:'outro',status:'PAGO'},
        'se7EjaFinancialTransitions/aluno':pending
    });
    const review={action:'eja-financial-transition-review',studentId:'aluno'};
    const decision={action:'eja-financial-transition-decide',studentId:'aluno',decision:'preserve_payments',expectedCreatedAt:pending.createdAt};
    const payload={...newStudent('52998224725'),studentId:'aluno',previousCourseId:'presencial',transfer:true};
    Object.assign(payload.student,{courseId:'unica',poloId:''});

    await assert.rejects(saveEjaEnrollment(db,payload,master),{status:409,safeCode:'EJA_REVIEW_PENDING'});
    const data=await reviewEjaTransition(db,review,master);
    assert.deepEqual(data.invoices.map(({id,amount,status,source})=>({id,amount,status,source})),
        [{id:'manual',amount:1400,status:'PAGO',source:'Matriz'}]);
    await assert.rejects(reviewEjaTransition(db,decision,{role:'financeiro'}),{status:403});
    await assert.rejects(reviewEjaTransition(db,{...decision,expectedCreatedAt:'2026-01-01'},master),{status:409});
    const closed=await reviewEjaTransition(db,decision,master);
    assert.equal(closed.transition.status,'reviewed');
    assert.equal(closed.transition.reviewNote,pending.reviewNote);
    assert.equal(closed.transition.billingAuthorized,false);
    assert.deepEqual(await reviewEjaTransition(db,decision,master),closed);
    await assert.rejects(assertTransitionBilling(db,'aluno'),{status:409});
    assert.deepEqual(db.rows.get('financeLogs/manual'),original);
    assert.deepEqual(db.rows.get('students/aluno').grades,{a:10});
    assert.equal([...db.rows.keys()].filter(key=>key.startsWith('financeLogs/')).length,2);
    await saveEjaEnrollment(db,payload,master);
    assert.equal(db.rows.get('students/aluno').courseId,'unica');
    await assert.rejects(assertTransitionBilling(db,'aluno'),{status:409});
});
