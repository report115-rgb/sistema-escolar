import {eligibleTechnicalAvatar} from './student-avatar.mjs';
import {readMaintenance} from './student-maintenance.mjs';

const release = 'portal-tecnico-2026-12';
const fail = (status, message) => { throw Object.assign(Error(message), {status}); };

export async function studentTechnicalRelease(db, body, user) {
    if (user.role !== 'aluno' || user.adminActor || !user.uid || !user.studentId ||
        user.student?.portalMustChangePassword) fail(403, 'Acesso exclusivo do aluno.');
    if (body.release !== release || !['status', 'dismiss'].includes(body.operation))
        fail(400, 'Nota de atualização inválida.');

    const student = user.student;
    if (student?.portalTechnicalReleaseRead === release) return {show: false, dismissed: true};
    if (!student?.courseId || student.partnerId) return {show: false};

    const [maintenance, course] = await Promise.all([
        readMaintenance(db),
        db.collection('courses').doc(student.courseId).get()
    ]);
    if ((maintenance.state === 'active' && ['all', 'technical'].includes(maintenance.scope)) ||
        !eligibleTechnicalAvatar(course.data())) return {show: false};

    if (body.operation === 'status') return {show: true};

    const ref = db.collection('students').doc(user.studentId);
    return db.runTransaction(async tx => {
        const fresh = (await tx.get(ref)).data();
        if (!fresh || fresh.se7AuthUid !== user.uid || (fresh.portalSessionVersion || 0) !== (user.portalVersion || 0) ||
            fresh.portalBlocked || fresh.portalMustChangePassword || fresh.se7AuthLock ||
            fresh.partnerId || fresh.courseId !== student.courseId)
            fail(403, 'Acesso alterado. Entre novamente.');
        if (fresh.portalTechnicalReleaseRead !== release) tx.update(ref, {portalTechnicalReleaseRead: release});
        return {show: false, dismissed: true};
    });
}
