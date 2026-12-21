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
    assert.deepEqual(await readMaintenance(db), {scope: 'off', exceptionId: '', revision: 0});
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
