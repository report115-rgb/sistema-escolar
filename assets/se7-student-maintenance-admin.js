(() => {
    const panel = document.getElementById('subtab-manutencao-portal');
    const form = panel.querySelector('form');
    const scope = form.elements.scope;
    const search = form.elements.student;
    const results = panel.querySelector('[data-student-results]');
    const selection = panel.querySelector('[data-student-selected]');
    const clear = panel.querySelector('[data-student-clear]');
    const status = panel.querySelector('[role=status]');
    const save = form.querySelector('[type=submit]');
    let configuration;
    let exceptionId = '';
    let studentsRequest;

    function students() {
        if (!studentsRequest) {
            studentsRequest = db.collection('students').get({source: 'server'})
                .then(snapshot => snapshot.docs.flatMap(doc => {
                    const {fullname, code, partnerId} = doc.data();
                    return partnerId ? [] : [{id: doc.id, fullname, code}];
                }))
                .catch(error => {
                    studentsRequest = null;
                    throw error;
                });
        }
        return studentsRequest;
    }

    function selectStudent(id, label = '') {
        exceptionId = id;
        selection.textContent = id ? label || 'Aluno de teste selecionado' : 'Nenhum aluno liberado';
        clear.hidden = !id;
        search.value = '';
        results.replaceChildren();
    }

    async function load() {
        form.hidden = true;
        status.textContent = 'Carregando manutenção…';
        try {
            configuration = await SE7.api('student-maintenance-read');
            scope.value = configuration.scope;
            selectStudent(configuration.exceptionId);
            form.hidden = false;
            status.textContent = '';
            if (exceptionId) {
                const id = exceptionId;
                const doc = await db.collection('students').doc(id).get();
                if (exceptionId === id && doc.exists) {
                    const {fullname, code} = doc.data();
                    selection.textContent = [fullname, code].filter(Boolean).join(' · ');
                }
            }
        } catch (error) {
            status.textContent = error.message;
        }
    }

    const normalize = value => String(value || '').normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
    search.addEventListener('input', async () => {
        const query = normalize(search.value.trim());
        results.replaceChildren();
        if (query.length < 2) return;
        try {
            const rows = await students();
            if (query !== normalize(search.value.trim())) return;
            const matching = rows.filter(row => normalize(row.fullname).includes(query)
                || normalize(row.code).includes(query)).slice(0, 12);
            results.textContent = matching.length ? '' : 'Nenhum aluno encontrado.';
            for (const {id, fullname, code} of matching) {
                const button = document.createElement('button');
                button.type = 'button';
                button.className = 'block w-full rounded-lg px-3 py-2 text-left hover:bg-slate-100 dark:hover:bg-slate-700';
                button.textContent = [fullname, code].filter(Boolean).join(' · ');
                button.addEventListener('click', () => selectStudent(id, button.textContent));
                results.append(button);
            }
        } catch (error) {
            results.textContent = error.message;
        }
    });
    clear.addEventListener('click', () => selectStudent(''));
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if (!configuration || save.disabled) return;
        const nextScope = scope.value;
        const nextException = exceptionId;
        if (nextScope !== 'off' && nextScope !== configuration.scope
            && !confirm('Ativar manutenção para: ' + scope.selectedOptions[0].textContent + '?')) return;
        save.disabled = scope.disabled = search.disabled = clear.disabled = true;
        results.replaceChildren();
        status.textContent = 'Salvando…';
        try {
            configuration = await SE7.api('student-maintenance-save', {
                scope: nextScope, exceptionId: nextException, revision: configuration.revision
            });
            status.textContent = nextScope === 'off' ? 'Manutenção desativada.' : 'Manutenção ativa.';
        } catch (error) {
            status.textContent = error.message;
        } finally {
            save.disabled = scope.disabled = search.disabled = clear.disabled = false;
        }
    });
    window.SE7StudentMaintenanceAdmin = {load};
})();
