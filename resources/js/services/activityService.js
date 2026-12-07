import { apiData } from './apiClient';

export const fetchProjectActivity = (projectId) => apiData(`/projects/${projectId}/activity`);
