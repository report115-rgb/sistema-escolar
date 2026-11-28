import test from 'node:test';
import assert from 'node:assert/strict';
import {saveEjaEnrollment} from '../server/eja-enrollment.mjs';

function database(seed) {
    const rows = new Map(Object.entries(seed));
    let sequence = 0;
    let queue = Promise.resolve();
    const snapshot = (path) => ({id:path.split('/').at(-1),exists:rows.has(path),data:()=>rows.get(path)});
    const query = (name, filters = []) => ({
        doc: (id = 'new-' + ++sequence) => ({path:name+'/'+id,id}),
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
