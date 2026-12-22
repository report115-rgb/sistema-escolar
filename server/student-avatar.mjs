import {validateProfile} from './user-profile.mjs';

const fail = (status, message) => { throw Object.assign(Error(message), {status}); };

export function eligibleEjaAvatar(course) {
    const level = String(course?.nivel || '').trim().toLowerCase();
    return ['eja', 'supletivo'].includes(level) || !level && (
        /^eja$/i.test(String(course?.sigla || '').trim()) || /\b(eja|supletivo)\b/i.test(course?.name || '')
    );
}

export function eligibleTechnicalAvatar(course) {
    return !['prova-unica', 'modular'].includes(course?.ejaMode) &&
        !eligibleEjaAvatar(course) && !/eja|supletivo/i.test(course?.name || '') &&
        !/^eja$/i.test(String(course?.sigla || '').trim()) &&
        (/t[eé]cnico/i.test(course?.nivel || '') || /\bt[eé]cnic[oa]\b/i.test(course?.name || ''));
}

export async function saveStudentAvatar(db, body, user) {
    if (user.role !== 'aluno' || user.adminActor || !user.uid || !user.studentId || user.student?.portalMustChangePassword)
        fail(403, 'Acesso exclusivo do aluno.');
    if (body.studentId && body.studentId !== user.studentId)
        fail(403, 'Você só pode alterar a própria foto.');

    const {photo} = validateProfile({name: 'Aluno SE7', photo: body.photo});
    if (!photo) fail(400, 'Escolha uma foto.');

    const ref = db.collection('students').doc(user.studentId);
    return db.runTransaction(async tx => {
        const snapshot = await tx.get(ref);
        if (!snapshot.exists) fail(404, 'Aluno não encontrado.');
        const student = snapshot.data();
        if (student.portalBlocked || student.portalMustChangePassword || student.se7AuthLock ||
            student.se7AuthUid !== user.uid || (student.portalSessionVersion || 0) !== (user.portalVersion || 0))
            fail(403, 'Acesso alterado. Entre novamente.');
        if (!student.courseId) fail(403, 'O cadastro de foto não está disponível para seu curso.');

        const course = (await tx.get(db.collection('courses').doc(student.courseId))).data();
        if (eligibleTechnicalAvatar(course)) {
            tx.update(ref, {fotoAluno: photo});
        } else if (eligibleEjaAvatar(course)) {
            tx.update(ref, {ejaAvatarPhoto: photo, ejaAvatarUpdatedAt: new Date().toISOString()});
        } else {
            fail(403, 'O cadastro de foto não está disponível para seu curso.');
        }
        return {photo};
    });
}
