import {studentAddressPatch} from '../assets/se7-student-address.js';
import {acceptsNewStudents} from '../assets/se7-class-format.js';
import {planEntry} from '../assets/se7-ingress-policy.js';
import {assertStudent} from './polos.mjs';
import {validId, validCPF} from './security.mjs';

const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const isEja = course => ['modular', 'prova-unica'].includes(course?.ejaMode);
const isPresential = course => course?.ejaMode === 'modular' && course.modularDelivery === 'presencial';
const textFields = [
    'fullname', 'dob', 'sexo', 'nacionalidade', 'whatsapp', 'email', 'rg', 'cpf',
    'cep', 'endereco', 'numero', 'bairro', 'cidade', 'estado', 'poloName', 'fotoAluno'
];

export async function singleExamOnlineClass(tx, db, courseId) {
    const classes = await tx.get(db.collection('classes').where('courseId', '==', courseId));
    const matching = classes.docs.filter(doc =>
        [doc.data().code, doc.data().name].some(value => String(value || '').trim().toUpperCase() === 'EJA-PU-001'));
    if (matching.length !== 1) fail(409, 'A turma online EJA-PU-001 precisa estar cadastrada uma única vez neste curso.');
    return matching[0];
}

export async function reconcileSingleExamClass(db, studentId) {
    const ref = db.collection('students').doc(validId(studentId));
    return db.runTransaction(async tx => {
        const student = (await tx.get(ref)).data();
        if (!student?.courseId || student.partnerId || student.classId?.trim() ||
            /^(cancelad[oa]|transferid[oa]|trancad[oa]|inativ[oa])$/i.test(String(student.status || '').trim())) return {};
        const course = (await tx.get(db.collection('courses').doc(student.courseId))).data();
        if (course?.ejaMode !== 'prova-unica') return {};
        const group = await singleExamOnlineClass(tx, db, student.courseId);
        const academicEntry = student.academicEntry?.state === 'awaiting_class'
            ? planEntry({...student, classId: group.id}) : undefined;
        const update = {classId: group.id, ...(academicEntry ? {academicEntry} : {})};
        tx.update(ref, update);
        return update;
    });
}

export async function saveEjaEnrollment(db, body, user) {
    if (!['master', 'secretaria'].includes(user.role)) fail(403, 'Acesso restrito ao master e à secretaria.');
    const input = body.student || {};
    const courseId = validId(input.courseId);
    const poloId = input.poloId ? validId(input.poloId) : '';
    if (!input.fullname?.trim?.() || typeof input.cpf !== 'string' || !validCPF(input.cpf)) {
        fail(400, 'Informe nome e CPF válido.');
    }
    const data = {courseId, poloId, legacyStudent: input.legacyStudent === true};
    for (const field of textFields) {
        if (typeof input[field] === 'string') data[field] = input[field];
    }
    if ([3, 6, 9].includes(input.ejaModularDurationMonths)) data.ejaModularDurationMonths = input.ejaModularDurationMonths;

    const students = db.collection('students');
    const courses = db.collection('courses');
    const classes = db.collection('classes');
    const editing = Boolean(body.studentId);
    const ref = editing ? students.doc(validId(body.studentId)) : students.doc();
    return db.runTransaction(async tx => {
        const [before, target] = await Promise.all([tx.get(ref), tx.get(courses.doc(courseId))]);
        const old = before.data();
        const course = target.data();
        if (!target.exists || editing && !before.exists) fail(409, 'Matrícula ou curso indisponível.');
        if (editing && (old.courseId || '') !== body.previousCourseId) fail(409, 'Matrícula alterada. Reabra o cadastro.');
        const changingCourse = Boolean(old?.courseId && old.courseId !== courseId);
        const source = changingCourse ? (await tx.get(courses.doc(old.courseId))).data() : null;
        const transfer = changingCourse && (isEja(source) || isEja(course));
        const single = course.ejaMode === 'prova-unica';
        if (!(single && editing && !changingCourse) && !input.email?.trim?.()) {
            fail(400, 'Informe o e-mail do aluno.');
        }
        if (user.role !== 'master') {
            if (!single || transfer) fail(403, 'Acesso restrito ao master.');
            if (editing) assertStudent(user, old);
            assertStudent(user, data);
        }
        if (!single) validId(poloId);
        if (old?.partnerId && single) fail(403, 'Matrícula vinculada a um parceiro.');
        if (transfer !== (body.transfer === true) || !transfer && !isPresential(course) && !single) {
            fail(409, 'A modalidade da matrícula mudou. Reabra o cadastro.');
        }
        const transitionRef = db.collection('se7EjaFinancialTransitions').doc(ref.id);
        const priorTransition = transfer ? (await tx.get(transitionRef)).data() : null;
        if (priorTransition?.status === 'awaiting_review' &&
            (priorTransition.fromCourseId !== old.courseId || priorTransition.toCourseId !== courseId)) {
            throw Object.assign(new Error('Já existe revisão financeira pendente para este aluno.'), {status:409,safeCode:'EJA_REVIEW_PENDING'});
        }

        if (!editing) {
            if (typeof input.code !== 'string' || typeof input.senhaAluno !== 'string') fail(400, 'Dados da nova matrícula incompletos.');
            const digits = input.cpf.replace(/\D/g, '');
            const masked = digits.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, '$1.$2.$3-$4');
            const duplicates = await Promise.all([...new Set([input.cpf, digits, masked])].map(cpf =>
                tx.get(students.where('poloId', '==', poloId).where('cpf', '==', cpf).limit(1))));
            if (duplicates.some(result => !result.empty)) fail(409, 'Já existe um cadastro com este CPF neste polo.');
        }

        let chosen;
        if (single) {
            chosen = await singleExamOnlineClass(tx, db, courseId);
        } else if (isPresential(course)) {
            const candidates = await tx.get(classes.where('courseId', '==', courseId));
            const matching = candidates.docs.filter(doc => doc.data().poloId === poloId && !doc.data().autoOnline);
            const current = matching.find(doc => doc.id === old?.classId);
            if (current) {
                chosen = current;
            } else {
                const eligible = matching.filter(doc => acceptsNewStudents(doc.data()) && ['forming', 'ongoing'].includes(doc.data().enrollmentStatus || 'forming'));
                eligible.sort((a, b) => Number(b.data().enrollmentStatus !== 'ongoing') -
                    Number(a.data().enrollmentStatus !== 'ongoing') || String(a.data().code || '').localeCompare(String(b.data().code || '')));
                for (const candidate of eligible) {
                    const roster = await tx.get(students.where('classId', '==', candidate.id));
                    const occupied = roster.docs.filter(doc => !/^(cancelad[oa]|transferid[oa]|trancad[oa]|inativ[oa])$/i.test(String(doc.data().status || '').trim())).length;
                    if (occupied < Number(candidate.data().capacity || 30)) {
                        chosen = candidate;
                        break;
                    }
                }
            }
            if (!chosen) fail(409, 'Nenhuma turma presencial com vagas neste polo.');
        } else {
            chosen = await tx.get(classes.doc(validId(input.classId)));
            if (!chosen.exists || chosen.data().courseId !== courseId || chosen.data().poloId !== poloId) {
                fail(409, 'Escolha uma turma vinculada ao curso e ao polo do aluno.');
            }
        }

        if(!single&&chosen.id!==old?.classId&&!acceptsNewStudents(chosen.data()))fail(409,'A turma está bloqueada para novas matrículas.');

        if (isPresential(course) && chosen.id !== old?.classId) {
            // A shared document serializes admissions even when the roster is empty.
            const lock = db.collection('se7EjaPresentialAdmissions').doc(chosen.id);
            const reservation = await tx.get(lock);
            tx.set(lock, {revision: (reservation.data()?.revision || 0) + 1});
        }

        if (transfer && priorTransition?.status !== 'awaiting_review') {
            tx.set(transitionRef, {
                studentId: ref.id, fromCourseId: old.courseId, toCourseId: courseId,
                status: 'awaiting_review', billingAuthorized: false, createdAt: new Date().toISOString(),
                createdBy: user.uid || user.email || 'master',
                previous: priorTransition ? {status: priorTransition.status, createdAt: priorTransition.createdAt} : null
            });
        }
        const enrollment = {...data, ...studentAddressPatch(input,old||{}), classId: chosen.id};
        // Edição de dados pessoais da Prova Única não altera o polo histórico oculto no formulário.
        if(single&&editing&&!changingCourse&&user.role==='master'){enrollment.poloId=old.poloId||'';enrollment.poloName=old.poloName||'';}
        if (editing) {
            tx.update(ref, enrollment);
        } else {
            tx.create(ref, {...enrollment, status: 'Ativo', documentos: {}, code: input.code, senhaAluno: input.senhaAluno});
        }
        return {id: ref.id, class: {...chosen.data(), id: chosen.id}};
    });
}
