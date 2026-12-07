import { getSupabaseClient } from './supabaseClient';
import { apiData } from './apiClient';

export const verifyCurrentSession = () => apiData('/session');

export const fetchWorkspace = () => apiData('/workspace');

export const signInWithGoogle = () => {
    return getSupabaseClient().auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: window.location.origin,
        },
    });
};

export const getCurrentSession = () => {
    return getSupabaseClient().auth.getSession();
};

export const signOut = () => {
    return getSupabaseClient().auth.signOut();
};
