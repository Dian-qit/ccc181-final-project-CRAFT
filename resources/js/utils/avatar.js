import { getProfileName } from './format';

export const renderAvatar = (target, name, url) => {
    const initials = name.trim().split(/\s+/u).filter(Boolean).slice(0, 2)
        .map((part) => [...part][0]).join('').toUpperCase() || '?';
    target.textContent = initials;

    if (url) {
        const photo = document.createElement('img');
        photo.alt = '';
        photo.loading = 'lazy';
        photo.decoding = 'async';
        photo.addEventListener('error', () => {
            if (target.children[0] === photo) {
                target.textContent = initials;
            }
        });
        photo.src = url;
        target.replaceChildren(photo);
    }
};

export const createProfileAvatar = (profileRelation) => {
    const profile = Array.isArray(profileRelation) ? profileRelation[0] : profileRelation;
    const avatar = document.createElement('span');
    avatar.className = 'member-avatar';
    avatar.setAttribute('aria-hidden', 'true');
    renderAvatar(avatar, getProfileName(profile), profile?.avatar_url);
    return avatar;
};

export const createProfileIdentity = (profile) => {
    const identity = document.createElement('span');
    identity.className = 'person-identity';
    const name = document.createElement('span');
    name.className = 'person-name';
    name.textContent = getProfileName(profile);
    identity.append(createProfileAvatar(profile), name);
    return identity;
};
