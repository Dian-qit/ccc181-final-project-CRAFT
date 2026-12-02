import { getSupabaseClient } from './supabaseClient';

export const fetchProjects = async () => {
    const { data, error } = await getSupabaseClient()
        .from('projects')
        .select('id,name,course_code,final_deadline,invite_code,project_members(user_id,role,profiles(full_name)),tasks(id,status)')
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

export const updateProject = (projectId, project) => {
    return getSupabaseClient()
        .from('projects')
        .update({
            name: project.name,
            course_code: project.courseCode,
            final_deadline: project.finalDeadline,
        })
        .eq('id', projectId)
        .select('id,name,course_code,final_deadline,invite_code')
        .single();
};

export const removeProjectMember = (projectId, userId) => {
    return getSupabaseClient().rpc('remove_project_member', {
        input_project_id: projectId,
        input_user_id: userId,
    });
};

export const deleteProject = async (projectId) => {
    const supabase = getSupabaseClient();
    const pageSize = 500;
    const storagePaths = [];
    let offset = 0;

    while (true) {
        const { data: tasks, error } = await supabase
            .from('tasks')
            .select('task_submissions(task_submission_files(storage_path))')
            .eq('project_id', projectId)
            .order('id')
            .range(offset, offset + pageSize - 1);

        if (error) {
            throw error;
        }

        storagePaths.push(...(tasks ?? []).flatMap((task) => {
            return (task.task_submissions ?? []).flatMap((submission) => {
                return (submission.task_submission_files ?? []).map((file) => file.storage_path);
            });
        }));

        if ((tasks ?? []).length < pageSize) {
            break;
        }

        offset += pageSize;
    }

    for (let index = 0; index < storagePaths.length; index += 100) {
        const { error } = await supabase.storage
            .from('craft-task-deliverables')
            .remove(storagePaths.slice(index, index + 100));

        if (error) {
            throw error;
        }
    }

    const { error } = await supabase.rpc('delete_project', {
        input_project_id: projectId,
    });

    if (error) {
        throw error;
    }
};
