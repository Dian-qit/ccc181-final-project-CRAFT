import { getSupabaseClient } from './supabaseClient';

const storageBucket = 'craft-task-deliverables';
const maximumFilesPerSubmission = 10;
const maximumFileSize = 25 * 1024 * 1024;
const maximumSubmissionSize = 50 * 1024 * 1024;
const contentTypesByExtension = {
    pdf: 'application/pdf',
    doc: 'application/msword',
    docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    ppt: 'application/vnd.ms-powerpoint',
    pptx: 'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    xls: 'application/vnd.ms-excel',
    xlsx: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    odt: 'application/vnd.oasis.opendocument.text',
    ods: 'application/vnd.oasis.opendocument.spreadsheet',
    odp: 'application/vnd.oasis.opendocument.presentation',
    jpg: 'image/jpeg',
    jpeg: 'image/jpeg',
    png: 'image/png',
    gif: 'image/gif',
    webp: 'image/webp',
    zip: 'application/zip',
    txt: 'text/plain',
    csv: 'text/csv',
    md: 'text/markdown',
    json: 'application/json',
    sql: 'text/plain',
    py: 'text/x-python',
    js: 'text/javascript',
    ts: 'text/plain',
    java: 'text/x-java-source',
    c: 'text/x-c',
    h: 'text/x-c',
    cpp: 'text/x-c++',
    hpp: 'text/x-c++',
    css: 'text/css',
};

const getContentType = (file) => {
    const extension = file.name.split('.').pop()?.toLowerCase();
    const contentType = extension && Object.hasOwn(contentTypesByExtension, extension)
        ? contentTypesByExtension[extension]
        : null;

    if (!contentType) {
        throw new Error(`“${file.name}” is not a supported file type.`);
    }

    return contentType;
};

export const submitTaskFiles = async (taskId, submitterId, selectedFiles) => {
    const files = Array.from(selectedFiles);

    if (files.length === 0 || files.length > maximumFilesPerSubmission) {
        throw new Error(`Choose between 1 and ${maximumFilesPerSubmission} files per submission.`);
    }

    const totalSize = files.reduce((size, file) => size + file.size, 0);

    if (totalSize > maximumSubmissionSize) {
        throw new Error('A submission cannot exceed 50 MB in total.');
    }

    const uploadFiles = files.map((file) => {
        if (file.size === 0 || file.size > maximumFileSize) {
            throw new Error(`“${file.name}” cannot exceed 25 MB.`);
        }

        return {
            file,
            contentType: getContentType(file),
        };
    });

    const supabase = getSupabaseClient();
    const submissionId = crypto.randomUUID();
    const uploadedPaths = [];
    const fileMetadata = [];

    try {
        for (const { file, contentType } of uploadFiles) {
            const storagePath = `${taskId}/${submitterId}/${submissionId}/${crypto.randomUUID()}`;
            const { error } = await supabase.storage
                .from(storageBucket)
                .upload(storagePath, file, {
                    contentType,
                    upsert: false,
                });

            if (error) {
                throw error;
            }

            uploadedPaths.push(storagePath);
            fileMetadata.push({
                file_name: file.name,
                storage_path: storagePath,
                content_type: contentType,
                file_size: file.size,
            });
        }

        const { error } = await supabase.rpc('create_task_submission', {
            input_submission_id: submissionId,
            input_task_id: taskId,
            input_files: fileMetadata,
        });

        if (error) {
            throw error;
        }

        return submissionId;
    } catch (error) {
        if (uploadedPaths.length > 0) {
            const { error: cleanupError } = await supabase.storage
                .from(storageBucket)
                .remove(uploadedPaths);

            if (cleanupError) {
                const originalMessage = error instanceof Error ? error.message : 'The submission failed.';

                throw new Error(`${originalMessage} Some uploaded files could not be cleaned up.`);
            }
        }

        throw error;
    }
};

export const downloadTaskSubmissionFile = async (storagePath) => {
    const { data, error } = await getSupabaseClient()
        .storage
        .from(storageBucket)
        .download(storagePath);

    if (error) {
        throw error;
    }

    return data;
};

export const reviewTaskSubmission = (submissionId, status) => {
    return getSupabaseClient().rpc('review_task_submission', {
        input_submission_id: submissionId,
        input_status: status,
    });
};
