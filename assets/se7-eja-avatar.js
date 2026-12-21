(() => {
    'use strict';

    const element = (tag, text) => {
        const node = document.createElement(tag);
        if (text) node.textContent = text;
        return node;
    };
    const student = () => typeof alunoLogado !== 'undefined' ? alunoLogado : null;
    const byId = id => document.getElementById(id);
    let mode = '';
    let dialog = null;

    const editable = () => Boolean(mode && student() && !student().portalMustChangePassword &&
        !window.SE7Preview?.active && !window.SE7AdminPortal?.active);
    const currentPhoto = () => {
        const profile = student();
        return (mode === 'eja' && profile?.ejaAvatarPhoto) || profile?.fotoAluno || '';
    };

    function icon(name) {
        const node = element('i');
        node.className = 'fa-solid ' + name;
        node.setAttribute('aria-hidden', 'true');
        return node;
    }

    function draw() {
        const box = byId('header-avatar-box');
        if (!box || !student()) return;
        const photo = currentPhoto();
        const image = element('img');
        image.alt = 'Foto do aluno';
        image.className = 'w-full h-full object-cover';
        image.addEventListener('error', () => {
            if (box.contains(image)) box.replaceChildren(icon('fa-user text-blue-200'));
        }, {once: true});
        if (photo) image.src = photo;
        box.replaceChildren(photo ? image : icon('fa-user text-blue-200'));

        const summary = byId('se7-technical-avatar');
        const action = byId('se7-technical-photo-action');
        if (!summary || !action) return;
        const canEdit = mode === 'technical' && editable();
        action.hidden = !canEdit;
        function setPlaceholder() {
            action.textContent = 'Adicionar foto';
            summary.setAttribute('aria-label', canEdit ? 'Opções do perfil, adicionar foto' : 'Opções do perfil');
            if (canEdit) {
                const camera = icon('fa-camera');
                camera.classList.add('se7-avatar-camera');
                const caption = element('span', 'Adicionar foto');
                caption.className = 'se7-avatar-caption';
                summary.replaceChildren(camera, caption);
            } else {
                summary.textContent = (student()?.fullname || '').trim().split(/\s+/).filter(Boolean)
                    .slice(0, 2).map(name => Array.from(name)[0]).join('').toUpperCase() || '⋯';
            }
        }
        if (photo) {
            action.textContent = 'Trocar foto';
            summary.setAttribute('aria-label', 'Opções do perfil');
            const avatar = image.cloneNode();
            avatar.alt = '';
            avatar.addEventListener('error', () => {
                if (summary.contains(avatar)) setPlaceholder();
            }, {once: true});
            summary.replaceChildren(avatar);
            if (avatar.complete && !avatar.naturalWidth) setPlaceholder();
        } else {
            setPlaceholder();
        }
    }

    function configure(course, technical) {
        const level = String(course?.nivel || '').trim().toLowerCase();
        const eja = ['eja', 'supletivo'].includes(level) || !level && (
            /^eja$/i.test(String(course?.sigla || '').trim()) || /\b(eja|supletivo)\b/i.test(course?.name || '')
        );
        mode = technical ? 'technical' : eja ? 'eja' : '';
        const target = byId('header-avatar-box')?.parentElement;
        if (target) {
            const canEdit = mode === 'eja' && editable();
            target.title = canEdit ? 'Toque para adicionar ou trocar sua foto' : 'Foto do perfil';
            target.style.cursor = canEdit ? 'pointer' : '';
            target.onclick = canEdit ? open : null;
            target.onkeydown = canEdit ? event => {
                if (event.key === 'Enter' || event.key === ' ') {
                    event.preventDefault();
                    open();
                }
            } : null;
            if (canEdit) {
                target.setAttribute('role', 'button');
                target.tabIndex = 0;
                target.setAttribute('aria-label', currentPhoto() ? 'Trocar foto' : 'Adicionar foto');
            } else {
                for (const name of ['role', 'tabindex', 'aria-label']) target.removeAttribute(name);
            }
        }
        draw();
    }

    async function preparePhoto(file, edge) {
        if (file.size > 8_000_000) throw Error('Escolha uma foto de até 8 MB.');
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type))
            throw Error('Escolha uma foto JPG, PNG ou WebP.');
        let bitmap;
        try {
            bitmap = await createImageBitmap(file);
        } catch {
            throw Error('Não foi possível abrir esta foto. Escolha outra imagem.');
        }
        try {
            const canvas = element('canvas');
            canvas.width = canvas.height = edge;
            const context = canvas.getContext('2d');
            const size = Math.min(bitmap.width, bitmap.height);
            context.fillStyle = '#fff';
            context.fillRect(0, 0, edge, edge);
            context.drawImage(bitmap, (bitmap.width - size) / 2, (bitmap.height - size) / 2, size, size, 0, 0, edge, edge);
            return canvas.toDataURL('image/jpeg', .82);
        } finally {
            bitmap.close();
        }
    }

    function open() {
        if (!editable() || dialog) return;
        const editingMode = mode;
        const studentId = student().id;
        const profileMenu = byId('se7-technical-profile');
        if (profileMenu) profileMenu.open = false;

        const modal = element('dialog');
        dialog = modal;
        modal.className = 'se7-eja-dialog';
        modal.style.maxWidth = '420px';
        modal.setAttribute('aria-labelledby', 'se7-avatar-dialog-title');
        const header = element('header');
        const title = element('h2', currentPhoto() ? 'Trocar foto' : 'Adicionar foto');
        title.id = 'se7-avatar-dialog-title';
        const close = element('button', 'Fechar');
        close.type = 'button';
        close.className = 'se7-eja-button';
        header.append(title, close);

        const form = element('form');
        const label = element('label', 'Escolha uma foto');
        const file = element('input');
        file.type = 'file';
        file.accept = 'image/jpeg,image/png,image/webp';
        label.append(file);
        const image = element('img');
        image.alt = 'Prévia da minha foto';
        image.style.cssText = 'width:120px;height:120px;object-fit:cover;border-radius:50%;justify-self:center';
        image.hidden = true;
        const text = editingMode === 'technical'
            ? 'A foto aparecerá no seu perfil, na carteirinha e no cadastro da instituição.'
            : 'A foto aparecerá no seu perfil do portal.';
        const status = element('p');
        status.setAttribute('role', 'status');
        const save = element('button', 'Salvar foto');
        save.type = 'submit';
        save.className = 'se7-eja-button';
        save.disabled = true;
        form.append(label, image, element('p', text), status, save);
        modal.append(header, form);

        let photo = '';
        let saving = false;
        close.onclick = () => { if (!saving) modal.close(); };
        modal.addEventListener('cancel', event => { if (saving) event.preventDefault(); });
        modal.onclose = () => {
            modal.remove();
            dialog = null;
            const target = editingMode === 'technical' ? byId('se7-technical-avatar') : byId('header-avatar-box')?.parentElement;
            target?.focus();
        };
        file.onchange = async () => {
            photo = '';
            image.hidden = true;
            save.disabled = true;
            const source = file.files[0];
            if (!source) return;
            file.disabled = true;
            status.textContent = 'Preparando foto…';
            try {
                photo = await preparePhoto(source, editingMode === 'technical' ? 240 : 160);
                if (!modal.open) return;
                image.src = photo;
                image.hidden = false;
                status.textContent = 'Foto pronta para salvar.';
                save.disabled = false;
            } catch (error) {
                file.value = '';
                status.textContent = error.message;
            } finally {
                file.disabled = false;
            }
        };
        form.onsubmit = async event => {
            event.preventDefault();
            if (saving || !photo || !editable() || student()?.id !== studentId) return;
            saving = true;
            save.disabled = close.disabled = file.disabled = true;
            save.textContent = 'Salvando…';
            try {
                const result = await SE7.api('student-avatar-save', {studentId, photo});
                const profile = student();
                if (profile?.id === studentId) {
                    profile[editingMode === 'technical' ? 'fotoAluno' : 'ejaAvatarPhoto'] = result.photo;
                    try { guardarSessaoPortal(profile); }
                    catch (error) { console.warn('Não foi possível atualizar a foto em cache.', error.message); }
                    draw();
                }
                modal.close();
            } catch (error) {
                status.textContent = 'Não foi possível salvar a foto. ' + error.message;
            } finally {
                saving = false;
                save.disabled = close.disabled = file.disabled = false;
                save.textContent = 'Salvar foto';
            }
        };

        document.body.append(modal);
        modal.showModal();
    }

    window.SE7StudentAvatar = {configure, draw, open};
})();
