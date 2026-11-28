import { getSupabaseClient } from './supabaseClient';

export const signInWithGoogle = () => {
    return getSupabaseClient().auth.signInWithOAuth({
        provider: 'google',
        options: {
            redirectTo: window.location.origin,
        },
    });
};

export const signInWithEmail = (email, password) => {
    return getSupabaseClient().auth.signInWithPassword({
        email,
        password,
    });
};

export const signUpWithEmail = (email, password, fullName) => {
    return getSupabaseClient().auth.signUp({
        email,
        password,
        options: {
            emailRedirectTo: window.location.origin,
            data: {
                full_name: fullName,
            },
        },
    });
};

export const getCurrentSession = () => {
    return getSupabaseClient().auth.getSession();
};

export const signOut = () => {
    return getSupabaseClient().auth.signOut();
};
