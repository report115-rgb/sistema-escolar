import test from 'node:test';
import assert from 'node:assert/strict';
import {saveStudentAvatar, eligibleEjaAvatar} from '../server/student-avatar.mjs';

const photo = 'data:image/jpeg;base64,' + Buffer.from([255, 216, 255, 224, 0, 16, 255, 217]).toString('base64');
const user = {role: 'aluno', uid: 'uid-s1', studentId: 's1', portalVersion: 2, student: {}};
const technical = {nivel: 'Técnico', name: 'Técnico em Enfermagem'};

function fixture(course, fields = {}) {
    const student = {
        courseId: 'c1', fotoAluno: 'foto-original', se7AuthUid: user.uid,
        portalSessionVersion: user.portalVersion, grades: {anatomia: 9}, ...fields
    };
    const writes = [];
    const db = {
        collection: col => ({doc: id => ({col, id})}),
        runTransaction: async callback => callback({
            get: async ref => ({exists: true, data: () => ref.col === 'students' ? student : course}),
            update: (ref, patch) => {
                writes.push({ref, patch});
                Object.assign(student, patch);
            }
        })
    };
    return {db, student, writes};
}

test('aluno Técnico adiciona ou troca a foto visível no Matriz e na carteirinha', async () => {
    for (const previous of ['', 'foto-original']) {
        const {db, student, writes} = fixture(technical, {fotoAluno: previous});
        assert.deepEqual(await saveStudentAvatar(db, {studentId: 's1', photo}, user), {photo});
        assert.equal(student.fotoAluno, photo);
        assert.deepEqual(student.grades, {anatomia: 9});
        assert.deepEqual(writes, [{ref: {col: 'students', id: 's1'}, patch: {fotoAluno: photo}}]);
    }
});

test('envio do EJA preserva a foto anterior do cadastro e o comportamento do perfil', async () => {
    for (const mode of ['prova-unica', 'modular']) {
        const {db, student, writes} = fixture({nivel: 'Supletivo', ejaMode: mode});
        await saveStudentAvatar(db, {photo}, user);
        assert.equal(student.ejaAvatarPhoto, photo);
        assert.equal(student.fotoAluno, 'foto-original');
        assert.deepEqual(Object.keys(writes[0].patch).sort(), ['ejaAvatarPhoto', 'ejaAvatarUpdatedAt']);
    }
});

test('funcionário, outro aluno, sessão alterada e foto inválida não gravam dados', async () => {
    const {db, writes} = fixture(technical);
    await assert.rejects(saveStudentAvatar(db, {photo}, {...user, role: 'master'}), /exclusivo/);
    await assert.rejects(saveStudentAvatar(db, {photo}, {...user, adminActor: {uid: 'master'}}), /exclusivo/);
    await assert.rejects(saveStudentAvatar(db, {photo, studentId: 's2'}, user), /própria/);
    await assert.rejects(saveStudentAvatar(db, {photo}, {...user, portalVersion: 1}), /Acesso alterado/);
    await assert.rejects(saveStudentAvatar(db, {photo}, {...user, uid: 'outro'}), /Acesso alterado/);
    await assert.rejects(saveStudentAvatar(db, {photo: 'data:image/svg+xml;base64,PHN2Zz4='}, user), /foto/);
    assert.equal(writes.length, 0);

    for (const fields of [{portalBlocked: true}, {portalMustChangePassword: true}, {se7AuthLock: true}]) {
        const blocked = fixture(technical, fields);
        await assert.rejects(saveStudentAvatar(blocked.db, {photo}, user), /Acesso alterado/);
        assert.equal(blocked.writes.length, 0);
    }
});

test('cadastro inexistente de curso ou modalidade sem suporte não habilitam a operação', async () => {
    for (const course of [undefined, {name: 'Planejamento'}, {name: 'Técnico em Enfermagem', ejaMode: 'modular'}]) {
        const {db, writes} = fixture(course);
        await assert.rejects(saveStudentAvatar(db, {photo}, user), /seu curso/);
        assert.equal(writes.length, 0);
    }
    assert.equal(eligibleEjaAvatar({nivel: 'Técnico', name: 'Planejamento EJA'}), false);
});
