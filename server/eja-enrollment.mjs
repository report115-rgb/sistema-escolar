import {acceptsNewStudents} from '../assets/se7-class-format.js';
import {validId, validCPF} from './security.mjs';

const fail = (status, message) => { throw Object.assign(new Error(message), {status}); };
const isEja = course => ['modular', 'prova-unica'].includes(course?.ejaMode);
const isPresential = course => course?.ejaMode === 'modular' && course.modularDelivery === 'presencial';
const textFields = [
    'fullname', 'dob', 'sexo', 'nacionalidade', 'whatsapp', 'email', 'rg', 'cpf',
    'cep', 'endereco', 'numero', 'bairro', 'cidade', 'estado', 'poloName', 'fotoAluno'
];

export async function saveEjaEnrollment(db, body, user) {
    if (user.role !== 'master') fail(403, 'Acesso restrito ao master.');
    const input = body.student || {};
    const courseId = validId(input.courseId);
    const poloId = validId(input.poloId);
    if (!input.fullname?.trim?.() || !input.email?.trim?.() || typeof input.cpf !== 'string' || !validCPF(input.cpf)) {
        fail(400, 'Informe nome, e-mail e CPF válido.');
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
        if (transfer !== (body.transfer === true) || !transfer && !isPresential(course)) {
            fail(409, 'A modalidade da matrícula mudou. Reabra o cadastro.');
        }
        const transitionRef = db.collection('se7EjaFinancialTransitions').doc(ref.id);
        const priorTransition = transfer ? (await tx.get(transitionRef)).data() : null;
        if (priorTransition?.status === 'awaiting_review' &&
            (priorTransition.fromCourseId !== old.courseId || priorTransition.toCourseId !== courseId)) {
            fail(409, 'Já existe revisão financeira pendente para este aluno.');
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
        if (isPresential(course)) {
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

        if(chosen.id!==old?.classId&&!acceptsNewStudents(chosen.data()))fail(409,'A turma está bloqueada para novas matrículas.');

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
        const enrollment = {...data, classId: chosen.id};
        if (editing) {
            tx.update(ref, enrollment);
        } else {
            tx.create(ref, {...enrollment, status: 'Ativo', documentos: {}, code: input.code, senhaAluno: input.senhaAluno});
        }
        return {id: ref.id, class: {...chosen.data(), id: chosen.id}};
    });
}
