import { supabase } from '../supabase';

export const getSupabaseClient = () => {
    if (!supabase) {
        throw new Error('Supabase authentication is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY, then redeploy or restart your local development server.');
    }

    return supabase;
};
