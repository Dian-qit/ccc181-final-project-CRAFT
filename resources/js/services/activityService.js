import { getSupabaseClient } from './supabaseClient';

export const fetchProjectActivity = async (projectId) => {
    const { data, error } = await getSupabaseClient()
        .from('project_activity')
        .select('id,event_type,task_title,changes,created_at,profiles!project_activity_actor_id_fkey(full_name)')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false })
        .limit(25);

    if (error) {
        throw error;
    }

    return data ?? [];
};
