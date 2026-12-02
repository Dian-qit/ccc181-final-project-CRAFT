import { getSupabaseClient } from './supabaseClient';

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
