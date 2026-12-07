import { getSupabaseClient } from './supabaseClient';

let workspaceVersion = 0;

export const getWorkspaceVersion = () => workspaceVersion;

export const invalidateWorkspace = () => { workspaceVersion += 1; };

export const apiRequest = async (path, { method = 'GET', body } = {}) => {
    try {
        const isFormData = body instanceof FormData;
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
                ...(body === undefined || isFormData ? {} : { 'Content-Type': 'application/json' }),
            },
            ...(body === undefined ? {} : { body: isFormData ? body : JSON.stringify(body) }),
        });
        let payload;
        try {
            payload = await response.json();
        } catch {
            const requestError = new Error(isFormData
                ? 'The server could not process the photo upload. Please try again.'
                : 'The server returned an unreadable response. Please try again.');
            requestError.status = response.status;
            throw requestError;
        }

        if (!response.ok) {
            const message = Object.values(payload.errors ?? {}).flat()[0]
                ?? payload.message
                ?? 'The workspace request failed.';
            const requestError = new Error(message);
            requestError.status = response.status;
            throw requestError;
        }

        if (!['GET', 'HEAD'].includes(method.toUpperCase())) {
            invalidateWorkspace();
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
