(() => {
    'use strict';

    const dialog = document.getElementById('se7-technical-release');
    const app = document.getElementById('main-app');
    const welcome = document.getElementById('se7-welcome');
    const release = dialog.dataset.release;
    const dismissed = new Set();
    const inProgress = new Set();
    const checked = new Map();
    let shownFor = '';

    const storageKey = id => 'se7-technical-release:' + release + ':' + id;
    const student = () => {
        if (!document.body.classList.contains('se7-technical-home') ||
            window.SE7Preview?.active || window.SE7AdminPortal?.active ||
            !alunoLogado?.id || alunoLogado.partnerId || alunoLogado.portalMustChangePassword) return null;
        return alunoLogado;
    };

    function hasDismissed(id) {
        if (dismissed.has(id)) return true;
        try { return localStorage.getItem(storageKey(id)) === '1'; }
        catch { return false; }
    }

    function portalReady() {
        return !document.hidden && !app.inert && app.style.display !== 'none' &&
            app.style.visibility !== 'hidden' && (!welcome || welcome.hidden);
    }

    async function remember(id) {
        if (inProgress.has(id) || student()?.id !== id) return;
        inProgress.add(id);
        try {
            const result = await SE7.api('student-technical-release', {release, operation: 'dismiss'});
            if (result.dismissed && student()?.id === id) alunoLogado.portalTechnicalReleaseRead = release;
        } catch (error) {
            console.warn('Não foi possível sincronizar a nota de atualização.', error.message);
        } finally {
            inProgress.delete(id);
        }
    }

    async function offer() {
        const profile = student();
        if (!profile || !portalReady() || dialog.open || profile.portalTechnicalReleaseRead === release) return;
        const {id} = profile;
        if (hasDismissed(id)) {
            await remember(id);
            return;
        }
        if (!checked.has(id)) {
            if (inProgress.has(id)) return;
            inProgress.add(id);
            try {
                const result = await SE7.api('student-technical-release', {release, operation: 'status'});
                checked.set(id, result.show === true);
                if (result.dismissed && student()?.id === id) alunoLogado.portalTechnicalReleaseRead = release;
            } catch {
                return;
            } finally {
                inProgress.delete(id);
            }
        }
        if (!checked.get(id) || student()?.id !== id || !portalReady() || hasDismissed(id) ||
            document.querySelector('dialog[open]') || document.getElementById('modal-carteirinha').style.display === 'flex') return;
        shownFor = id;
        dialog.showModal();
    }

    function dismiss() {
        const id = shownFor;
        if (!dialog.open || !id) return;
        dismissed.add(id);
        try { localStorage.setItem(storageKey(id), '1'); } catch {}
        dialog.close();
        void remember(id);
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
        shownFor = '';
        pressedOutside = false;
        document.dispatchEvent(new Event('se7:portal-ready'));
    });

    document.addEventListener('se7:portal-ready', () => void offer());
    document.addEventListener('visibilitychange', () => void offer());
    document.addEventListener('close', event => { if (event.target !== dialog) void offer(); }, true);
    window.addEventListener('online', () => void offer());
    window.SE7TechnicalRelease = {offer};
})();
