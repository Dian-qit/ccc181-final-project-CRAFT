import { apiData } from './apiClient';

export const fetchProfile = () => apiData('/profile');

export const saveProfile = ({ firstName, lastName, program = null }) => apiData('/profile', {
    method: 'PATCH',
    body: { first_name: firstName.trim(), last_name: lastName.trim(), program: program?.trim() || null },
});

export const uploadProfileAvatar = (file) => {
    const form = new FormData();
    form.append('avatar', file);
    return apiData('/profile/avatar', { method: 'POST', body: form });
};

export const removeProfileAvatar = () => apiData('/profile/avatar', { method: 'DELETE' });
