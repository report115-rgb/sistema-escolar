(() => {
    const panel = document.getElementById('subtab-manutencao-portal');
    const form = panel.querySelector('form');
    const scope = form.elements.scope;
    const mode = form.elements.mode;
    const start = form.elements.startsAt;
    const end = form.elements.endsAt;
    const startField = panel.querySelector('[data-maintenance-start]');
    const endField = panel.querySelector('[data-maintenance-end]');
    const dates = panel.querySelector('[data-maintenance-dates]');
    const state = panel.querySelector('[data-maintenance-state]');
    const period = panel.querySelector('[data-maintenance-period]');
    const stop = panel.querySelector('[data-maintenance-stop]');
    const date = new Intl.DateTimeFormat('pt-BR', {timeZone: 'America/Sao_Paulo', dateStyle: 'short', timeStyle: 'short'});
    const inputDate = new Intl.DateTimeFormat('sv-SE', {
        timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit',
        hour: '2-digit', minute: '2-digit', hourCycle: 'h23'
    });
    const localInputValue = timestamp => timestamp === null ? '' : inputDate.format(timestamp).replace(' ', 'T');
    const search = form.elements.student;
    const results = panel.querySelector('[data-student-results]');
    const selection = panel.querySelector('[data-student-selected]');
    const clear = panel.querySelector('[data-student-clear]');
    const status = panel.querySelector('[role=status]');
    const save = form.querySelector('[type=submit]');
    let configuration;
    let exceptionId = '';
    let studentsRequest, boundaryTimer, busy;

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

    function showFields() {
        startField.hidden = start.disabled = mode.value !== 'scheduled';
        endField.hidden = end.disabled = mode.value === 'indefinite';
        dates.hidden = end.disabled;
        start.required = !start.disabled;
        end.required = !end.disabled;
        const current = panel.dataset.maintenanceState;
        save.textContent = current === 'active' ? 'Atualizar manutenção'
            : current === 'scheduled' && mode.value === 'scheduled' ? 'Atualizar agendamento'
            : mode.value === 'scheduled' ? 'Agendar manutenção' : 'Ativar manutenção';
    }

    function renderState() {
        clearTimeout(boundaryTimer);
        const {scope: audience, startsAtMs, endsAtMs} = configuration;
        const now = Date.now();
        const off = audience === 'off' || (endsAtMs !== null && endsAtMs <= now);
        const scheduled = !off && startsAtMs > now;
        panel.dataset.maintenanceState = off ? 'off' : scheduled ? 'scheduled' : 'active';
        state.textContent = off ? 'Manutenção desativada' : scheduled ? 'Manutenção agendada' : 'Manutenção ativa';
        stop.hidden = off;
        stop.textContent = scheduled ? 'Cancelar agendamento' : 'Desativar manutenção';
        const label = Array.from(scope.options).find(option => option.value === audience)?.textContent;
        period.textContent = off ? '' : [
            label,
            scheduled && 'Início ' + date.format(startsAtMs),
            endsAtMs !== null ? 'Término ' + date.format(endsAtMs) : 'Por tempo indeterminado'
        ].filter(Boolean).join(' · ');
        showFields();
        const next = scheduled ? startsAtMs : off ? null : endsAtMs;
        if (next !== null) boundaryTimer = setTimeout(renderState, Math.min(next - now + 100, 2147483647));
    }

    async function load() {
        if (busy) return;
        form.hidden = true;
        status.textContent = 'Carregando manutenção…';
        try {
            configuration = await SE7.api('student-maintenance-read');
            scope.value = configuration.scope === 'off' ? 'all' : configuration.scope;
            selectStudent(configuration.exceptionId);
            mode.value = configuration.state === 'scheduled' ? 'scheduled'
                : configuration.state === 'active' && configuration.endsAtMs !== null ? 'immediate' : 'indefinite';
            start.value = mode.value === 'scheduled' ? localInputValue(configuration.startsAtMs) : '';
            end.value = mode.value === 'indefinite' ? '' : localInputValue(configuration.endsAtMs);
            renderState();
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
    form.addEventListener('change', event => {
        if (event.target.name === 'mode') showFields();
    });

    async function changeMaintenance(disable) {
        if (!configuration || busy) return;
        const endingSchedule = disable && panel.dataset.maintenanceState === 'scheduled';
        const request = disable ? {scope: 'off', exceptionId: configuration.exceptionId} : {
            scope: scope.value, exceptionId, mode: mode.value, startsAt: start.value, endsAt: end.value
        };
        const fields = form.querySelector('fieldset');
        busy = save.disabled = stop.disabled = fields.disabled = true;
        results.replaceChildren();
        status.textContent = 'Atualizando manutenção…';
        try {
            configuration = await SE7.api('student-maintenance-save', {
                ...request, revision: configuration.revision
            });
            renderState();
            status.textContent = disable ? (endingSchedule ? 'Agendamento cancelado.' : 'Manutenção desativada.')
                : configuration.state === 'scheduled' ? 'Agendamento salvo.' : 'Programação salva.';
        } catch (error) {
            status.textContent = error.message;
        } finally {
            busy = save.disabled = stop.disabled = fields.disabled = false;
        }
    }

    form.addEventListener('submit', event => {
        event.preventDefault();
        void changeMaintenance(false);
    });
    stop.addEventListener('click', () => void changeMaintenance(true));
    window.SE7StudentMaintenanceAdmin = {load};
})();
