import { getSupabaseClient } from './supabaseClient';

export const fetchProjects = async () => {
    const { data, error } = await getSupabaseClient()
        .from('projects')
        .select('id,name,course_code,final_deadline,invite_code,project_members(user_id,role,profiles(full_name))')
        .order('created_at', { ascending: false });

    if (error) {
        throw error;
    }

    return data ?? [];
};

export const createProject = (project) => {
    return getSupabaseClient()
        .from('projects')
        .insert(project);
};

export const joinProject = (inviteCode) => {
    return getSupabaseClient().rpc('join_project', {
        input_invite_code: inviteCode,
    });
};
