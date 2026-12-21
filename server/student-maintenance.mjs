const scopes = ['off', 'all', 'technical', 'eja'];
const collection = 'se7PortalControls';
const documentId = 'maintenance';

const settingsRef = db => db.collection(collection).doc(documentId);
const error = (status, message, safeCode) => Object.assign(new Error(message), {status, safeCode});

export async function readMaintenance(db) {
    const data = (await settingsRef(db).get()).data() || {};
    return {
        scope: scopes.includes(data.scope) ? data.scope : 'off',
        exceptionId: data.exceptionId || '',
        revision: data.revision || 0
    };
}

export async function assertStudentMaintenance(db, studentId, student) {
    if (student.partnerId) return;
    const {scope, exceptionId} = await readMaintenance(db);
    if (scope === 'off' || exceptionId === studentId) return;
    if (scope !== 'all') {
        const course = student.courseId
            ? (await db.collection('courses').doc(student.courseId).get()).data() || {}
            : {};
        const eja = ['prova-unica', 'modular'].includes(course.ejaMode)
            || /^\s*(eja|supletivo)\s*$/i.test(course.nivel || '')
            || /^\s*eja\s*$/i.test(course.sigla || '')
            || /eja|supletivo/i.test(course.name || '');
        const technical = !eja && (/t[eé]cnico/i.test(course.nivel || '')
            || /\bt[eé]cnic[oa]\b/i.test(course.name || ''));
        if (scope === 'eja' ? !eja : !technical) return;
    }
    throw error(403, 'Portal do aluno em manutenção. Tente novamente mais tarde.', 'PORTAL_MAINTENANCE');
}

export async function saveMaintenance(db, {scope, exceptionId = '', revision}, actorUid) {
    if (!scopes.includes(scope) || typeof exceptionId !== 'string'
        || (exceptionId && !/^[A-Za-z0-9_-]{1,150}$/.test(exceptionId))
        || !Number.isSafeInteger(revision) || revision < 0) {
        throw error(400, 'Confira o público e o aluno de teste.');
    }
    const ref = settingsRef(db);
    return db.runTransaction(async tx => {
        const previous = (await tx.get(ref)).data() || {};
        if ((previous.revision || 0) !== revision) {
            throw error(409, 'A configuração foi alterada em outra sessão. Reabra a aba e tente novamente.');
        }
        if (exceptionId) {
            const student = (await tx.get(db.collection('students').doc(exceptionId))).data();
            if (!student || student.partnerId) throw error(400, 'Selecione um aluno da Matriz.');
        }
        const settings = {scope, exceptionId, revision: revision + 1};
        tx.set(ref, {...settings, updatedBy: actorUid, updatedAt: new Date().toISOString()});
        return settings;
    });
}
