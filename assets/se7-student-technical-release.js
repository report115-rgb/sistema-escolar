(() => {
    'use strict';

    const dialog = document.getElementById('se7-technical-release');
    const app = document.getElementById('main-app');
    const welcome = document.getElementById('se7-welcome');
    const title = document.getElementById('se7-technical-release-title');
    const technicalList = document.getElementById('se7-technical-release-list');
    const singleExamList = document.getElementById('se7-single-exam-release-list');
    const technical = {
        release: dialog.dataset.release,
        readField: 'portalTechnicalReleaseRead',
        title: title.textContent
    };
    const singleExam = {
        release: dialog.dataset.singleExamRelease,
        readField: 'portalSingleExamReleaseRead',
        title: 'Novidades na EJA Prova Única'
    };
    const dismissed = new Set();
    const inProgress = new Set();
    const checked = new Map();
    let shown = null;

    function session() {
        if (window.SE7Preview?.active || window.SE7AdminPortal?.active ||
            !alunoLogado?.id || alunoLogado.portalMustChangePassword) return null;
        const config = document.body.classList.contains('se7-single-exam-portal') ? singleExam :
            document.body.classList.contains('se7-technical-home') && !alunoLogado.partnerId ? technical : null;
        if (!config) return null;
        return {config, key: 'se7-technical-release:' + config.release + ':' + alunoLogado.id};
    }

    function hasDismissed(key) {
        if (dismissed.has(key)) return true;
        try { return localStorage.getItem(key) === '1'; }
        catch { return false; }
    }

    function portalReady() {
        return !document.hidden && !app.inert && app.style.display !== 'none' &&
            app.style.visibility !== 'hidden' && (!welcome || welcome.hidden);
    }

    async function remember({config, key}) {
        if (inProgress.has(key) || session()?.key !== key) return;
        inProgress.add(key);
        try {
            const result = await SE7.api('student-technical-release', {release: config.release, operation: 'dismiss'});
            if (result.dismissed && session()?.key === key) alunoLogado[config.readField] = config.release;
        } catch (error) {
            console.warn('Não foi possível sincronizar a nota de atualização.', error.message);
        } finally {
            inProgress.delete(key);
        }
    }

    async function offer() {
        const current = session();
        if (!current || !portalReady() || dialog.open) return;
        const {config, key} = current;
        if (alunoLogado[config.readField] === config.release) return;
        if (hasDismissed(key)) {
            await remember(current);
            return;
        }
        if (!checked.has(key)) {
            if (inProgress.has(key)) return;
            inProgress.add(key);
            try {
                const result = await SE7.api('student-technical-release', {release: config.release, operation: 'status'});
                checked.set(key, result.show === true);
                if (result.dismissed && session()?.key === key) alunoLogado[config.readField] = config.release;
            } catch {
                return;
            } finally {
                inProgress.delete(key);
            }
        }
        if (!checked.get(key) || session()?.key !== key || !portalReady() || hasDismissed(key) ||
            document.querySelector('dialog[open]') || document.getElementById('modal-carteirinha').style.display === 'flex') return;
        title.textContent = config.title;
        technicalList.hidden = config !== technical;
        singleExamList.hidden = config !== singleExam;
        shown = current;
        dialog.showModal();
    }

    function dismiss() {
        if (!dialog.open || !shown) return;
        const current = shown;
        dismissed.add(current.key);
        try { localStorage.setItem(current.key, '1'); } catch {}
        dialog.close();
        void remember(current);
    }

    function outside(event) {
        if (event.target !== dialog) return false;
        const bounds = dialog.getBoundingClientRect();
        return event.clientX < bounds.left || event.clientX > bounds.right ||
            event.clientY < bounds.top || event.clientY > bounds.bottom;
    }

    let pressedOutside = false;
    dialog.addEventListener('pointerdown', event => { pressedOutside = outside(event); });
    dialog.addEventListener('click', event => {
        if (pressedOutside && outside(event)) dismiss();
        pressedOutside = false;
    });
    dialog.addEventListener('cancel', event => {
        event.preventDefault();
        dismiss();
    });
    document.getElementById('se7-technical-release-close').addEventListener('click', dismiss);
    dialog.addEventListener('close', () => {
        shown = null;
        pressedOutside = false;
        document.dispatchEvent(new Event('se7:portal-ready'));
    });

    document.addEventListener('se7:portal-ready', () => void offer());
    document.addEventListener('visibilitychange', () => void offer());
    document.addEventListener('close', event => { if (event.target !== dialog) void offer(); }, true);
    window.addEventListener('online', () => void offer());
    window.SE7TechnicalRelease = {offer};
})();
