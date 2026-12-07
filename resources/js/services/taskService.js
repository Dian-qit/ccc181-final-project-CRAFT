import { apiData, apiRequest } from './apiClient';

export const fetchProjectTasks = (projectId) => apiData(`/projects/${projectId}/tasks`);

export const fetchWorkspaceTasks = () => apiData('/tasks');

export const saveProjectTask = (task) => apiRequest(
    `/projects/${task.projectId}/tasks${task.id ? `/${task.id}` : ''}`,
    {
        method: task.id ? 'PATCH' : 'POST',
        body: {
            title: task.title,
            description: task.description,
            due_date: task.dueDate,
            status: task.status,
            assignee_ids: task.assigneeIds,
        },
    },
);

export const deleteProjectTask = (taskId) => apiRequest(`/tasks/${taskId}`, {
    method: 'DELETE',
});

export const updateProjectTaskStatus = (taskId, status) => apiRequest(`/tasks/${taskId}/status`, {
    method: 'PATCH',
    body: { status },
});
