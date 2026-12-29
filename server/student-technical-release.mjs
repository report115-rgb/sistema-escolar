import {eligibleTechnicalAvatar} from './student-avatar.mjs';
import {readMaintenance} from './student-maintenance.mjs';

const technicalRelease = 'portal-tecnico-2026-12';
const singleExamRelease = 'portal-eja-prova-unica-2026-12';
const fail = (status, message) => { throw Object.assign(Error(message), {status}); };

export async function studentTechnicalRelease(db, body, user) {
    if (user.role !== 'aluno' || user.adminActor || !user.uid || !user.studentId ||
        user.student?.portalMustChangePassword) fail(403, 'Acesso exclusivo do aluno.');
    const {release} = body;
    if (![technicalRelease, singleExamRelease].includes(release) || !['status', 'dismiss'].includes(body.operation))
        fail(400, 'Nota de atualização inválida.');

    const student = user.student;
    const technical = release === technicalRelease;
    const readField = technical ? 'portalTechnicalReleaseRead' : 'portalSingleExamReleaseRead';
    if (student?.[readField] === release) return {show: false, dismissed: true};
    if (!student?.courseId || (technical && student.partnerId)) return {show: false};

    const [course, maintenance] = await Promise.all([
        db.collection('courses').doc(student.courseId).get(),
        technical ? readMaintenance(db) : null
    ]);
    const eligible = technical ? eligibleTechnicalAvatar(course.data()) : course.data()?.ejaMode === 'prova-unica';
    if (!eligible || (maintenance?.state === 'active' && ['all', 'technical'].includes(maintenance.scope)))
        return {show: false};

    if (body.operation === 'status') return {show: true};

    const ref = db.collection('students').doc(user.studentId);
    return db.runTransaction(async tx => {
        const fresh = (await tx.get(ref)).data();
        if (!fresh || fresh.se7AuthUid !== user.uid || (fresh.portalSessionVersion || 0) !== (user.portalVersion || 0) ||
            fresh.portalBlocked || fresh.portalMustChangePassword || fresh.se7AuthLock ||
            (technical && fresh.partnerId) || fresh.courseId !== student.courseId)
            fail(403, 'Acesso alterado. Entre novamente.');
        if (fresh[readField] !== release) tx.update(ref, {[readField]: release});
        return {show: false, dismissed: true};
    });
}
