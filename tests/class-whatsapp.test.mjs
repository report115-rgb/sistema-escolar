import assert from 'node:assert/strict';
import test from 'node:test';
import {classWhatsAppLink, readClassWhatsAppForMaster, readClassWhatsAppForStudent} from '../server/class-whatsapp.mjs';
import {saveClass} from '../server/class-registration.mjs';

const aLink = 'https://chat.whatsapp.com/InviteForA';
const bLink = 'https://chat.whatsapp.com/InviteForB';
const admin = {role:'master', uid:'master'};
const aluno = {role:'aluno', uid:'auth-s1', studentId:'s1', portalVersion:2};

function fixture() {
    const student = {se7AuthUid:'auth-s1', portalSessionVersion:2, status:'Ativo', classId:'a', courseId:'c', poloId:'p'};
    const rows = new Map([
        ['students/s1', student],
        ['courses/c', {name:'Técnico em Enfermagem', sigla:'ENF'}],
        ['polos/p', {name:'Vigia', active:true}],
        ['classes/a', {name:'Turma A', courseId:'c', poloId:'p', number:1, code:'ENF-001'}],
        ['classes/b', {name:'Turma B', courseId:'c', poloId:'p', number:2, code:'ENF-002'}],
        ['se7ClassWhatsAppInvites/a', {link:aLink}],
        ['se7ClassWhatsAppInvites/b', {link:bLink}]
    ]);
    const ref = (collection, id) => {
        const path = collection + '/' + id;
        return {id, path, get: async () => ({exists:rows.has(path), data:() => rows.get(path)})};
    };
    const db = {
        collection: name => ({
            doc: id => ref(name, id),
            where: (key, _, value) => ({name,key,value})
        }),
        runTransaction: work => work({
            get: refOrQuery => refOrQuery.get ? refOrQuery.get() : {
                docs:[...rows].filter(([path,data]) =>
                    path.startsWith(refOrQuery.name + '/') && data[refOrQuery.key] === refOrQuery.value
                ).map(([path,data]) => ({id:path.split('/').at(-1),data:() => data}))
            },
            set: (doc, data, options) => rows.set(doc.path, options?.merge ? {...rows.get(doc.path),...data} : data),
            delete: doc => rows.delete(doc.path)
        })
    };
    return {db, student, rows};
}

test('aceita e normaliza somente convites válidos do WhatsApp', () => {
    assert.equal(classWhatsAppLink(' '+aLink+'?mode=ac_t '), aLink);
    assert.equal(classWhatsAppLink(' '), '');
    for (const value of [null, 'https://whatsapp.com/example', 'https://example.com/chat.whatsapp.com/InviteForA',
        'https://chat.whatsapp.com.example.com/InviteForA', 'https://chat.whatsapp.com@evil.example/InviteForA',
        'http://chat.whatsapp.com/InviteForA', 'https://chat.whatsapp.com/InviteForA/extra']) {
        assert.throws(() => classWhatsAppLink(value), {status:400});
    }
});

test('o convite segue a turma atual no cadastro do aluno', async () => {
    const {db, student, rows} = fixture();
    assert.deepEqual(await readClassWhatsAppForStudent(db, {...aluno, classId:'b'}), {link:aLink, className:'Turma A'});
    student.classId = 'b';
    assert.equal((await readClassWhatsAppForStudent(db, aluno)).link,bLink);
    student.status = 'Transferido';
    assert.equal((await readClassWhatsAppForStudent(db, aluno)).link,'');
    student.status = 'Ativo';
    student.partnerId = 'outra-instituicao';
    assert.equal((await readClassWhatsAppForStudent(db, aluno)).link,'');
    student.partnerId = '';
    rows.get('classes/b').poloId = 'outro';
    assert.equal((await readClassWhatsAppForStudent(db, aluno)).link,'');
    await assert.rejects(readClassWhatsAppForStudent(db, {...aluno, adminActor:admin}), {status:403});
    await assert.rejects(readClassWhatsAppForMaster(db, aluno, 'b'), {status:403});
});

test('o convite não é oferecido na EJA, nem quando existe um link na turma', async () => {
    const {db, rows} = fixture();
    for (const course of [
        {ejaMode:'prova-unica'},
        {ejaMode:'modular', modularDelivery:'online'},
        {name:'Supletivo', nivel:'EJA'}
    ]) {
        rows.set('courses/c', course);
        assert.deepEqual(await readClassWhatsAppForStudent(db, aluno), {link:'', className:''});
    }
    rows.set('courses/c', {name:'Técnico em Enfermagem', sigla:'ENF'});
    rows.get('classes/a').autoOnline = true;
    assert.deepEqual(await readClassWhatsAppForStudent(db, aluno), {link:'', className:''});
});

test('salva na configuração privada, preserva nas demais edições e permite remover', async () => {
    const {db, rows} = fixture();
    const classData = {id:'a',courseId:'c',poloId:'p'};
    const result = await saveClass(db, {...classData,whatsappInvite:'https://chat.whatsapp.com/NewInviteA'}, admin);
    assert.equal(result.whatsappInvite,undefined);
    assert.equal(rows.get('classes/a').whatsappInvite,undefined);
    await saveClass(db, {...classData,semestre:'2027.1'}, admin);
    assert.equal((await readClassWhatsAppForMaster(db, admin, 'a')).link,'https://chat.whatsapp.com/NewInviteA');
    await saveClass(db, {...classData,whatsappInvite:''}, admin);
    assert.equal((await readClassWhatsAppForStudent(db, aluno)).link,'');
    assert.equal((await readClassWhatsAppForMaster(db, admin, 'b')).link,bLink);
});
