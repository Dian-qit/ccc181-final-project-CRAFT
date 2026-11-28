import { supabase } from '../supabase';

export const getSupabaseClient = () => {
    if (!supabase) {
        throw new Error('Add your Supabase URL and public key to .env, then restart Vite to enable authentication.');
    }

    return supabase;
};
