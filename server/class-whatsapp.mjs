import {validId} from './security.mjs';
import {isEja} from './eja-policy.mjs';

export const classWhatsAppRef = (db, classId) => db.collection('se7ClassWhatsAppInvites').doc(classId);
const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };

export function classWhatsAppLink(value) {
    if (typeof value === 'string' && value.trim() === '') return '';
    const match = typeof value === 'string' && value.length <= 300
        ? /^https:\/\/chat\.whatsapp\.com\/([A-Za-z0-9_-]{6,128})\/?(?:\?[^\s#]*)?$/.exec(value.trim())
        : null;
    if (!match) fail(400, 'Cole um link de convite do grupo que comece com https://chat.whatsapp.com/.');
    return 'https://chat.whatsapp.com/' + match[1];
}

export async function readClassWhatsAppForMaster(db, actor, classId) {
    if (actor.role !== 'master') fail(403, 'Configuração exclusiva do Master.');
    const id = validId(classId);
    const group = await db.collection('classes').doc(id).get();
    if (!group.exists) fail(404, 'Turma não encontrada.');
    const invite = await classWhatsAppRef(db, id).get();
    return {link: invite.data()?.link || ''};
}

export async function readClassWhatsAppForStudent(db, actor) {
    if (actor.role !== 'aluno' || actor.adminActor || actor.student?.portalMustChangePassword) {
        fail(403, 'Entre com a conta do aluno para consultar o grupo da turma.');
    }
    return db.runTransaction(async tx => {
        const student = (await tx.get(db.collection('students').doc(validId(actor.studentId)))).data();
        if (!student || student.se7AuthUid !== actor.uid || (student.portalSessionVersion || 0) !== (actor.portalVersion || 0)
            || student.portalBlocked || student.portalMustChangePassword || student.se7AuthLock
            || !['Ativo', 'Ativa'].includes(student.status) || !student.classId) {
            return {link: '', className: ''};
        }
        const id = validId(student.classId);
        const group = (await tx.get(db.collection('classes').doc(id))).data();
        if (!group || group.courseId !== student.courseId
            || (student.poloId && group.poloId && student.poloId !== group.poloId)
            || (student.partnerId || '') !== (group.partnerId || '')) {
            return {link: '', className: ''};
        }
        const course = (await tx.get(db.collection('courses').doc(validId(student.courseId)))).data();
        if (!course || isEja(course) || ['prova-unica', 'modular'].includes(course.ejaMode) || group.autoOnline === true) {
            return {link: '', className: ''};
        }
        const invite = (await tx.get(classWhatsAppRef(db, id))).data();
        return {link: invite?.link || '', className: group.name || group.code || ''};
    }, {readOnly: true});
}
