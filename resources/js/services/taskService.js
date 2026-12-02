import { getSupabaseClient } from './supabaseClient';

export const fetchProjectTasks = async (projectId) => {
    const { data, error } = await getSupabaseClient()
        .from('tasks')
        .select('id,project_id,created_by,title,description,due_date,status,created_at,updated_at,task_assignees(user_id,profiles(full_name)),task_submissions(id,submitted_by,status,submitted_at,reviewed_by,reviewed_at,profiles!task_submissions_submitted_by_fkey(full_name),reviewer:profiles!task_submissions_reviewed_by_fkey(full_name),task_submission_files(id,file_name,storage_path,content_type,file_size,uploaded_at),task_submission_links(id,title,url,created_at))')
        .eq('project_id', projectId)
        .order('created_at', { ascending: false });

    if (error) {
        throw error;
    }

    return data ?? [];
};

export const fetchWorkspaceTasks = async (userId) => {
    const { data, error } = await getSupabaseClient()
        .from('tasks')
        .select('id,project_id,title,description,due_date,status,project:projects(name,course_code),task_assignees!inner(user_id)')
        .eq('task_assignees.user_id', userId)
        .order('due_date', { ascending: true, nullsFirst: false })
        .order('created_at', { ascending: false });

    if (error) {
        throw error;
    }

    return data ?? [];
};

export const saveProjectTask = (task) => {
    return getSupabaseClient().rpc('save_project_task', {
        input_task_id: task.id,
        input_project_id: task.projectId,
        input_title: task.title,
        input_description: task.description,
        input_due_date: task.dueDate,
        input_status: task.status,
        input_assignee_ids: task.assigneeIds,
    });
};

export const deleteProjectTask = (taskId) => {
    return getSupabaseClient().rpc('delete_project_task', {
        input_task_id: taskId,
    });
};

export const updateProjectTaskStatus = (taskId, status) => {
    return getSupabaseClient().rpc('update_project_task_status', {
        input_task_id: taskId,
        input_status: status,
    });
};
