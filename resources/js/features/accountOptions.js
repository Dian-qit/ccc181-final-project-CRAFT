import { fetchProfile, saveProfile, uploadProfileAvatar, removeProfileAvatar } from '../services/profileService';
import { signInWithGoogle } from '../services/authService';

export const initializeAccountOptions = ({ onProfileChanged } = {}) => {
    const element = (id) => document.querySelector(`#${id}`);
    const menu = element('account-menu');
    const menuTrigger = element('account-menu-trigger');
    const menuMessage = element('account-menu-message');
    const viewButton = element('view-profile-button');
    const switchButton = element('switch-account-button');
    const profileDialog = element('profile-dialog');
    const profileMessage = element('profile-message');
    const editButton = element('edit-profile-button');
    const editDialog = element('profile-edit-dialog');
    const editForm = element('profile-edit-form');
    const firstName = element('profile-first-name');
    const lastName = element('profile-last-name');
    const program = element('profile-college-program');
    const photoInput = element('profile-avatar-file');
    const editMessage = element('profile-edit-message');
    const saveButton = element('save-profile-button');
    let user = null;
    let account = {};
    let loadSequence = 0;
    let saveSequence = 0;
    let removePhoto = false;
    let previewUrl = null;

    const name = () => account.profile?.full_name || user?.email?.split('@')[0] || 'Student';
    const avatar = (target, url = account.profile?.avatar_url) => {
        target.textContent = name().trim().split(/\s+/u).filter(Boolean).slice(0, 2).map((part) => [...part][0]).join('').toUpperCase();
        if (url) {
            const photo = document.createElement('img');
            photo.src = url;
            photo.alt = '';
            photo.addEventListener('error', () => {
                if (target.firstChild === photo) { avatar(target, null); }
            });
            target.replaceChildren(photo);
        }
    };

    const render = () => {
        element('account-name').textContent = name();
        element('account-menu-name').textContent = name();
        element('account-menu-email').textContent = user?.email ?? '';
        element('profile-full-name').textContent = name();
        element('profile-email').textContent = user?.email ?? '';
        element('profile-program').textContent = account.profile?.program ?? '';
        element('profile-project-count').textContent = String(account.stats?.projects ?? 0);
        element('profile-task-count').textContent = String(account.stats?.tasks_assigned ?? 0);
        element('profile-completed-count').textContent = String(account.stats?.tasks_completed ?? 0);
        element('profile-file-count').textContent = String(account.stats?.files_submitted ?? 0);
        for (const id of ['account-avatar', 'account-menu-avatar', 'profile-avatar']) {
            avatar(element(id));
        }
        element('sign-out-button').textContent = user ? `Log out of ${name()}` : 'Log out';
    };

    const applyProfile = (profile) => {
        account = { ...account, profile };
        render();
    };

    const releasePreview = () => {
        if (previewUrl) {
            URL.revokeObjectURL(previewUrl);
            previewUrl = null;
        }
    };

    const clear = () => {
        loadSequence += 1;
        saveSequence += 1;
        user = null;
        account = {};
        menu.open = false;
        profileDialog.close();
        editDialog.close();
        releasePreview();
        render();
    };

    viewButton.addEventListener('click', async () => {
        if (!user) { return; }
        menu.open = false;
        const sequence = ++loadSequence;
        profileMessage.textContent = 'Loading your profile...';
        profileMessage.classList.remove('is-error');
        editButton.disabled = true;
        profileDialog.showModal();
        try {
            const freshAccount = await fetchProfile();
            if (sequence !== loadSequence) { return; }
            account = freshAccount;
            render();
            profileMessage.textContent = '';
        } catch (error) {
            if (sequence === loadSequence) {
                profileMessage.textContent = error.message ?? 'We could not load your profile.';
                profileMessage.classList.add('is-error');
            }
        } finally {
            if (sequence === loadSequence) { editButton.disabled = false; }
        }
    });
    element('close-profile').addEventListener('click', () => profileDialog.close());
    profileDialog.addEventListener('close', () => { loadSequence += 1; });

    editButton.addEventListener('click', () => {
        if (!user) { return; }
        profileDialog.close();
        editForm.reset();
        firstName.value = account.profile?.first_name ?? '';
        lastName.value = account.profile?.last_name ?? '';
        program.value = account.profile?.program ?? '';
        photoInput.value = '';
        removePhoto = false;
        releasePreview();
        avatar(element('profile-avatar-preview'));
        editMessage.textContent = '';
        editMessage.classList.remove('is-error');
        saveButton.disabled = false;
        saveButton.textContent = 'Save changes';
        editDialog.showModal();
        firstName.focus();
    });
    for (const id of ['close-profile-edit', 'cancel-profile-edit']) {
        element(id).addEventListener('click', () => editDialog.close());
    }
    editDialog.addEventListener('close', () => {
        saveSequence += 1;
        releasePreview();
    });

    photoInput.addEventListener('change', () => {
        releasePreview();
        const file = photoInput.files?.[0];
        if (!file) { avatar(element('profile-avatar-preview'), removePhoto ? null : account.profile?.avatar_url); return; }
        if (!['image/jpeg', 'image/png', 'image/webp'].includes(file.type) || file.size > 2 * 1024 * 1024) {
            photoInput.value = '';
            editMessage.textContent = 'Choose a JPG, PNG, or WebP image up to 2 MB.';
            editMessage.classList.add('is-error');
            avatar(element('profile-avatar-preview'), removePhoto ? null : account.profile?.avatar_url);
            return;
        }
        removePhoto = false;
        previewUrl = URL.createObjectURL(file);
        avatar(element('profile-avatar-preview'), previewUrl);
        editMessage.textContent = '';
    });
    element('remove-profile-photo').addEventListener('click', () => {
        releasePreview();
        photoInput.value = '';
        removePhoto = true;
        avatar(element('profile-avatar-preview'), null);
    });

    editForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        if (!user) { return; }
        const sequence = ++saveSequence;
        const currentUserId = user.id;
        const isCurrent = () => sequence === saveSequence && currentUserId === user?.id;
        const givenName = firstName.value.trim();
        const surname = lastName.value.trim();
        if (!givenName || !surname) {
            editMessage.textContent = 'Enter your first name and surname.';
            editMessage.classList.add('is-error');
            return;
        }
        saveButton.disabled = true;
        saveButton.textContent = 'Saving...';
        editMessage.textContent = '';
        try {
            const profile = await saveProfile({ firstName: givenName, lastName: surname, program: program.value });
            if (!isCurrent()) { return; }
            applyProfile(profile);
            const file = photoInput.files?.[0];
            if (file || removePhoto) {
                const updatedProfile = file ? await uploadProfileAvatar(file) : await removeProfileAvatar();
                if (!isCurrent()) { return; }
                applyProfile(updatedProfile);
            }
            await onProfileChanged?.();
            if (isCurrent()) { editDialog.close(); }
        } catch (error) {
            if (isCurrent()) {
                editMessage.textContent = error.message ?? 'We could not save your profile.';
                editMessage.classList.add('is-error');
            }
        } finally {
            if (isCurrent()) { saveButton.disabled = false; saveButton.textContent = 'Save changes'; }
        }
    });

    switchButton.addEventListener('click', async () => {
        switchButton.disabled = true;
        menuMessage.textContent = '';
        try {
            const { error } = await signInWithGoogle({ chooseAccount: true });
            if (error) { throw error; }
        } catch (error) {
            menuMessage.textContent = error.message ?? 'We could not open Google. Please try again.';
            menuMessage.classList.add('is-error');
        } finally {
            switchButton.disabled = false;
        }
    });

    document.addEventListener('click', (event) => {
        if (menu.open && !menu.contains(event.target)) { menu.open = false; }
    });
    menu.addEventListener('keydown', (event) => {
        if (event.key === 'Escape') { menu.open = false; menuTrigger.focus(); }
        if (!['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(event.key)) { return; }
        const items = [...menu.querySelectorAll('[role="menuitem"]:not([disabled])')];
        if (!items.length) { return; }
        event.preventDefault();
        menu.open = true;
        const index = items.indexOf(document.activeElement);
        let next = index + (event.key === 'ArrowDown' ? 1 : -1);
        if (index < 0) { next = event.key === 'ArrowUp' ? items.length - 1 : 0; }
        if (event.key === 'Home') { next = 0; }
        if (event.key === 'End') { next = items.length - 1; }
        next = (next + items.length) % items.length;
        items[next].focus();
    });

    return {
        setAccount(currentUser, currentAccount = {}) {
            clear();
            user = currentUser;
            account = currentAccount ?? {};
            saveButton.disabled = false;
            switchButton.disabled = false;
            menuMessage.textContent = '';
            render();
        },
        clear,
    };
};
