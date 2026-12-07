import { apiData, apiRequest } from './apiClient';
import { getSupabaseClient } from './supabaseClient';

export const submitTaskFiles = async (taskId, selectedFiles, linkTitle = '', linkUrl = '') => {
    const files = Array.from(selectedFiles);
    const plan = await apiData(`/tasks/${taskId}/submission-uploads`, {
        method: 'POST',
        body: {
            files: files.map((file) => ({ file_name: file.name, file_size: file.size })),
            link_title: linkTitle.trim() || null,
            link_url: linkUrl.trim() || null,
        },
    });

    try {
        for (const [index, upload] of plan.files.entries()) {
            const token = new URL(upload.upload_url).searchParams.get('token');
            const { error } = await getSupabaseClient().storage
                .from(plan.bucket)
                .uploadToSignedUrl(upload.storage_path, token, files[index], {
                    contentType: upload.content_type,
                });

            if (error) {
                throw error;
            }
        }

        return await apiData(`/tasks/${taskId}/submissions`, {
            method: 'POST',
            body: { ticket: plan.ticket },
        });
    } catch (error) {
        const { error: cleanupError } = await apiRequest(`/tasks/${taskId}/submission-uploads`, {
            method: 'DELETE',
            body: { ticket: plan.ticket },
        });

        if (cleanupError && cleanupError.status !== 409) {
            throw new Error(`${error.message ?? 'The submission failed.'} Some uploads could not be cleaned up.`);
        }

        throw error;
    }
};

export const downloadTaskSubmissionFile = async (fileId) => {
    const { url } = await apiData(`/submission-files/${fileId}/download`, { method: 'POST' });
    const response = await fetch(url);

    if (!response.ok) {
        throw new Error('We could not download that file. Please try again.');
    }

    return response.blob();
};

export const reviewTaskSubmission = (submissionId, status) => apiRequest(`/submissions/${submissionId}/review`, {
    method: 'PATCH',
    body: { status },
});
