import {parseTime} from './eja-partner-maintenance.mjs';

const scopes = ['off', 'all', 'technical', 'eja'];
const collection = 'se7PortalControls';
const documentId = 'maintenance';

const settingsRef = db => db.collection(collection).doc(documentId);
const error = (status, message, safeCode) => Object.assign(new Error(message), {status, safeCode});

export async function readMaintenance(db, now = Date.now()) {
    const data = (await settingsRef(db).get()).data() || {};
    const scope = scopes.includes(data.scope) ? data.scope : 'off';
    const startsAtMs = data.startsAtMs ?? null;
    const endsAtMs = data.endsAtMs ?? null;
    const state = scope === 'off' || (endsAtMs !== null && now >= endsAtMs) ? 'off'
        : startsAtMs !== null && now < startsAtMs ? 'scheduled' : 'active';
    return {scope, exceptionId: data.exceptionId || '', revision: data.revision || 0,
        startsAtMs, endsAtMs, state};
}

export async function publicMaintenance(db) {
    const {state, scope, endsAtMs} = await readMaintenance(db);
    return state === 'active' ? {scope, endsAtMs} : {scope: 'off', endsAtMs: null};
}

export async function assertStudentMaintenance(db, studentId, student, now = Date.now()) {
    if (student.partnerId) return;
    const {scope, exceptionId, state, endsAtMs} = await readMaintenance(db, now);
    if (state !== 'active' || exceptionId === studentId) return;
    const course = student.courseId
        ? (await db.collection('courses').doc(student.courseId).get()).data() || {}
        : {};
    const eja = ['prova-unica', 'modular'].includes(course.ejaMode)
        || /^\s*(eja|supletivo)\s*$/i.test(course.nivel || '')
        || /^\s*eja\s*$/i.test(course.sigla || '')
        || /eja|supletivo/i.test(course.name || '');
    const technical = !eja && (/t[eé]cnico/i.test(course.nivel || '')
        || /\bt[eé]cnic[oa]\b/i.test(course.name || ''));
    if (scope === 'eja' && !eja || scope === 'technical' && !technical) return;
    throw Object.assign(error(403, 'Portal do aluno em manutenção. Tente novamente mais tarde.', 'PORTAL_MAINTENANCE'), {
        maintenance: {scope, endsAtMs, audience: technical ? 'technical' : eja ? 'eja' : 'other'}
    });
}

export async function saveMaintenance(db, {
    scope, exceptionId = '', revision, mode = 'indefinite', startsAt, endsAt
}, actorUid, now = Date.now()) {
    if (!scopes.includes(scope) || typeof exceptionId !== 'string'
        || (exceptionId && !/^[A-Za-z0-9_-]{1,150}$/.test(exceptionId))
        || !Number.isSafeInteger(revision) || revision < 0) {
        throw error(400, 'Confira o público e o aluno de teste.');
    }
    if (!['indefinite', 'immediate', 'scheduled'].includes(mode)) {
        throw error(400, 'Selecione o tipo de manutenção.');
    }
    const startsAtMs = scope === 'off' ? null : mode === 'scheduled' ? parseTime(startsAt) : now;
    const endsAtMs = scope === 'off' || mode === 'indefinite' ? null : parseTime(endsAt);
    if (scope !== 'off' && ((mode === 'scheduled' && startsAtMs < now)
        || (endsAtMs !== null && endsAtMs <= startsAtMs))) {
        throw error(400, 'Informe um período futuro com término depois do início.');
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
        const settings = {scope, exceptionId, revision: revision + 1, startsAtMs, endsAtMs};
        tx.set(ref, {...settings, updatedBy: actorUid, updatedAt: new Date(now).toISOString()});
        return {...settings, state: scope === 'off' ? 'off' : startsAtMs > now ? 'scheduled' : 'active'};
    });
}
