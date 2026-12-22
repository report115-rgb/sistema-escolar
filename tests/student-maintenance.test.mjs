import assert from 'node:assert/strict';
import test from 'node:test';
import {assertStudentMaintenance, readMaintenance, saveMaintenance} from '../server/student-maintenance.mjs';

function fixture() {
    const documents = new Map([
        ['students/teste', {courseId: 'technical'}],
        ['students/parceiro', {courseId: 'eja', partnerId: 'eja-partner'}],
        ['courses/technical', {name: 'Técnico em Enfermagem'}],
        ['courses/eja', {ejaMode: 'modular'}],
        ['courses/single', {nivel: 'Supletivo', ejaMode: 'prova-unica'}],
        ['courses/other', {nivel: 'Graduação'}]
    ]);
    const db = {
        collection(name) {
            return {doc(id) {
                const path = name + '/' + id;
                return {path, get: async () => ({data: () => documents.get(path)})};
            }};
        },
        runTransaction: async work => work({
            get: ref => ref.get(),
            set: (ref, data) => documents.set(ref.path, data)
        })
    };
    return db;
}

const denied = {status: 403, safeCode: 'PORTAL_MAINTENANCE'};

test('manutenção inicial desativada, bloqueio geral e exceção por ID', async () => {
    const db = fixture();
    assert.deepEqual(await readMaintenance(db), {scope: 'off', exceptionId: '', revision: 0, startsAtMs: null, endsAtMs: null, state: 'off'});
    await assertStudentMaintenance(db, 'outro', {courseId: 'technical'});
    await saveMaintenance(db, {scope: 'all', exceptionId: 'teste', revision: 0}, 'master');
    await assertStudentMaintenance(db, 'teste', {courseId: 'technical'});
    await assert.rejects(assertStudentMaintenance(db, 'outro', {courseId: 'technical'}), denied);
    await assert.rejects(assertStudentMaintenance(db, 'graduacao', {courseId: 'other'}), denied);
    await assert.rejects(assertStudentMaintenance(db, 'sem-curso', {}), denied);
    await assertStudentMaintenance(db, 'parceiro', {courseId: 'eja', partnerId: 'eja-partner'});
    await saveMaintenance(db, {scope: 'off', revision: 1}, 'master');
    await assertStudentMaintenance(db, 'outro', {courseId: 'technical'});
});

test('Técnico e EJA são independentes e incluem as modalidades cadastradas', async () => {
    const db = fixture();
    await saveMaintenance(db, {scope: 'technical', revision: 0}, 'master');
    await assert.rejects(assertStudentMaintenance(db, 't1', {courseId: 'technical'}), denied);
    await assertStudentMaintenance(db, 'e1', {courseId: 'eja'});
    await saveMaintenance(db, {scope: 'eja', revision: 1}, 'master');
    await assertStudentMaintenance(db, 't1', {courseId: 'technical'});
    await assert.rejects(assertStudentMaintenance(db, 'e1', {courseId: 'eja'}), denied);
    await assert.rejects(assertStudentMaintenance(db, 'e2', {courseId: 'single'}), denied);
    await assertStudentMaintenance(db, 'g1', {courseId: 'other'});
});

test('salvamento valida a exceção e rejeita uma revisão antiga', async () => {
    const db = fixture();
    await assert.rejects(saveMaintenance(db, {scope: 'all', exceptionId: 'parceiro', revision: 0}, 'master'), {status: 400});
    await assert.rejects(saveMaintenance(db, {scope: 'all', exceptionId: 'ausente', revision: 0}, 'master'), {status: 400});
    await saveMaintenance(db, {scope: 'technical', revision: 0}, 'master');
    await assert.rejects(saveMaintenance(db, {scope: 'all', revision: 0}, 'master'), {status: 409});
    assert.equal((await readMaintenance(db)).scope, 'technical');
});

test('manutenção agendada bloqueia somente no intervalo e o término libera automaticamente', async () => {
    const db = fixture();
    const now = Date.parse('2026-12-21T10:00:00-03:00');
    const start = Date.parse('2026-12-21T11:00:00-03:00');
    const end = Date.parse('2026-12-21T12:00:00-03:00');
    const student = {courseId: 'technical'};
    const config = await saveMaintenance(db, {scope:'technical', mode:'scheduled', revision:0,
        startsAt:'2026-12-21T11:00', endsAt:'2026-12-21T12:00', exceptionId:'teste'}, 'master', now);
    assert.equal(config.state, 'scheduled');
    assert.equal(config.startsAtMs, start);
    assert.equal(config.endsAtMs, end);
    await assertStudentMaintenance(db, 'outro', student, start - 1);
    await assert.rejects(assertStudentMaintenance(db, 'outro', student, start), denied);
    await assertStudentMaintenance(db, 'teste', student, start);
    assert.equal((await readMaintenance(db, end - 1)).state, 'active');
    await assertStudentMaintenance(db, 'outro', student, end);
    assert.equal((await readMaintenance(db, end)).state, 'off');
});

test('início imediato respeita término, data inválida é rejeitada e desativação encerra na hora', async () => {
    const db = fixture();
    const now = Date.parse('2026-12-21T10:00:00-03:00');
    await assert.rejects(saveMaintenance(db, {scope:'all', mode:'immediate', revision:0,
        endsAt:'2026-12-21T09:59'}, 'master', now), {status:400});
    await assert.rejects(saveMaintenance(db, {scope:'all', mode:'scheduled', revision:0,
        startsAt:'2026-02-31T10:00', endsAt:'2026-12-21T11:00'}, 'master', now), {status:400});
    await saveMaintenance(db, {scope:'all', mode:'immediate', revision:0,
        endsAt:'2026-12-21T11:00'}, 'master', now);
    await assert.rejects(assertStudentMaintenance(db, 'outro', {}, now), denied);
    await saveMaintenance(db, {scope:'off', revision:1}, 'master', now);
    await assertStudentMaintenance(db, 'outro', {}, now);
});

test('configuração anterior sem datas continua ativa até o Master desativar', async () => {
    const db = fixture();
    const doc = db.collection('se7PortalControls').doc('maintenance');
    await db.runTransaction(tx => tx.set(doc, {scope:'technical', revision:2}));
    assert.equal((await readMaintenance(db)).state, 'active');
    await assert.rejects(assertStudentMaintenance(db, 'outro', {courseId:'technical'}), denied);
});
