import { createClient } from '@supabase/supabase-js';

const supabaseUrl = document.querySelector('meta[name="supabase-url"]')?.content
    || import.meta.env.VITE_SUPABASE_URL;
const supabaseAnonKey = document.querySelector('meta[name="supabase-anon-key"]')?.content
    || import.meta.env.VITE_SUPABASE_ANON_KEY;

export const supabase = supabaseUrl && supabaseAnonKey
    ? createClient(supabaseUrl, supabaseAnonKey)
    : null;
