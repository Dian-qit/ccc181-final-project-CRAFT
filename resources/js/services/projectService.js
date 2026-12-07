import { apiData, apiRequest } from './apiClient';

export const fetchProjects = () => apiData('/projects');

export const createProject = (project) => apiRequest('/projects', {
    method: 'POST',
    body: project,
});

export const joinProject = (inviteCode) => apiRequest('/projects/join', {
    method: 'POST',
    body: { invite_code: inviteCode },
});

export const updateProject = (projectId, project) => apiRequest(`/projects/${projectId}`, {
    method: 'PATCH',
    body: {
        name: project.name,
        course_code: project.courseCode,
        final_deadline: project.finalDeadline,
    },
});

export const removeProjectMember = (projectId, userId) => apiRequest(`/projects/${projectId}/members/${userId}`, {
    method: 'DELETE',
});

export const deleteProject = (projectId) => apiData(`/projects/${projectId}`, {
    method: 'DELETE',
});
