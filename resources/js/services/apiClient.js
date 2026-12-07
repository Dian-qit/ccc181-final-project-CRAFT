import { getSupabaseClient } from './supabaseClient';

let workspaceVersion = 0;

export const getWorkspaceVersion = () => workspaceVersion;

export const apiRequest = async (path, { method = 'GET', body } = {}) => {
    try {
        const { data, error } = await getSupabaseClient().auth.getSession();

        if (error) {
            throw error;
        }

        if (!data.session?.access_token) {
            throw new Error('Sign in to use the workspace.');
        }

        const response = await fetch(`/api/v1${path}`, {
            method,
            headers: {
                Accept: 'application/json',
                Authorization: `Bearer ${data.session.access_token}`,
                ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
            },
            ...(body === undefined ? {} : { body: JSON.stringify(body) }),
        });
        const payload = await response.json();

        if (!response.ok) {
            const message = Object.values(payload.errors ?? {}).flat()[0]
                ?? payload.message
                ?? 'The workspace request failed.';
            const requestError = new Error(message);
            requestError.status = response.status;
            throw requestError;
        }

        if (!['GET', 'HEAD'].includes(method.toUpperCase())) {
            workspaceVersion += 1;
        }

        return { data: payload.data, error: null };
    } catch (error) {
        return {
            data: null,
            error: error instanceof Error ? error : new Error(error.message ?? 'The workspace request failed.'),
        };
    }
};

export const apiData = async (path, options) => {
    const { data, error } = await apiRequest(path, options);

    if (error) {
        throw error;
    }

    return data;
};
