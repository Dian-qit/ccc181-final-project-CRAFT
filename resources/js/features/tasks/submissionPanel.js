import {
    downloadTaskSubmissionFile,
    reviewTaskSubmission,
    submitTaskFiles,
} from '../../services/submissionService';
import { formatActivityTimestamp, getProfileName } from '../../utils/format';
import { submissionStatusLabels, acceptedSubmissionExtensions } from './taskLabels';
import { showActionError, showToast } from '../toastNotifications';

export const createSubmissionPanelActions = (context) => {
    const { state, actions } = context;

    const uploadSubmission = async (task, fileInput, linkTitleInput, linkUrlInput, submitButton) => {
        const files = fileInput.files;

        if (!state.currentUser) {
            actions.setTaskMessage('Sign in before submitting work.', true);
            return;
        }

        submitButton.disabled = true;
        actions.setTaskMessage('');

        try {
            await submitTaskFiles(
                task.id,
                files,
                linkTitleInput.value,
                linkUrlInput.value,
            );
            fileInput.value = '';
            linkTitleInput.value = '';
            linkUrlInput.value = '';

            showToast('Your work was submitted.');
            await actions.loadTasks();
            await actions.loadActivity();
        } catch (error) {
            actions.setTaskMessage(
                error instanceof Error ? error.message : 'We could not upload your submission. Please try again.',
                true,
            );
            showActionError(error, 'We could not upload your submission. Please try again.');
        } finally {
            submitButton.disabled = false;
        }
    };

    const downloadSubmissionFile = async (file, downloadButton) => {
        downloadButton.disabled = true;
        actions.setTaskMessage('');

        try {
            const fileBlob = await downloadTaskSubmissionFile(file.id);
            const downloadUrl = URL.createObjectURL(fileBlob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = file.file_name;
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
        } catch (error) {
            actions.setTaskMessage(
                error instanceof Error ? error.message : 'We could not download that file. Please try again.',
                true,
            );
            showActionError(error, 'We could not download that file. Please try again.');
        } finally {
            downloadButton.disabled = false;
        }
    };

    const setSubmissionReviewStatus = async (submission, nextStatus, reviewActions) => {
        if (!nextStatus) {
            return;
        }

        const actionButtons = reviewActions.querySelectorAll('button');
        actionButtons.forEach((button) => {
            button.disabled = true;
        });
        actions.setTaskMessage('');

        try {
            const { error } = await reviewTaskSubmission(submission.id, nextStatus);

            if (error) {
                throw error;
            }

            showToast('Submission review updated.');
            await actions.loadTasks();
            await actions.loadActivity();
        } catch (error) {
            actions.setTaskMessage(
                error instanceof Error ? error.message : 'We could not update the review status. Please try again.',
                true,
            );
            showActionError(error, 'We could not update the review status. Please try again.');
        } finally {
            actionButtons.forEach((button) => {
                button.disabled = false;
            });
        }
    };

    const createSubmissionEntry = (task, submission) => {
        const entry = document.createElement('li');
        entry.className = 'submission-entry';

        const header = document.createElement('div');
        header.className = 'submission-entry-header';

        const submitter = document.createElement('p');
        submitter.className = 'submission-submitter';
        submitter.textContent = `Submitted by ${getProfileName(submission.profiles)}`;

        const status = document.createElement('span');
        status.className = `submission-status submission-status-${submission.status}`;
        status.textContent = submissionStatusLabels[submission.status] ?? submission.status;
        header.append(submitter, status);
        entry.append(header);

        const submittedAt = document.createElement('time');
        submittedAt.className = 'submission-timestamp';
        submittedAt.dateTime = submission.submitted_at;
        submittedAt.textContent = formatActivityTimestamp(submission.submitted_at);
        entry.append(submittedAt);

        if (submission.reviewed_at) {
            const reviewer = document.createElement('p');
            reviewer.className = 'submission-reviewer';
            reviewer.textContent = `Reviewed by ${getProfileName(submission.reviewer)} · ${formatActivityTimestamp(submission.reviewed_at)}`;
            entry.append(reviewer);
        }

        const files = document.createElement('ul');
        files.className = 'submission-files';

        for (const file of submission.task_submission_files ?? []) {
            const fileItem = document.createElement('li');
            const downloadButton = document.createElement('button');
            downloadButton.type = 'button';
            downloadButton.className = 'submission-download-button';
            downloadButton.textContent = file.file_name;
            downloadButton.addEventListener('click', () => {
                void downloadSubmissionFile(file, downloadButton);
            });
            fileItem.append(downloadButton);
            files.append(fileItem);
        }

        if (files.childElementCount > 0) {
            entry.append(files);
        }

        const links = document.createElement('ul');
        links.className = 'submission-links';

        for (const link of submission.task_submission_links ?? []) {
            const linkItem = document.createElement('li');
            const externalLink = document.createElement('a');
            let parsedUrl;

            try {
                parsedUrl = new URL(link.url);
            } catch {
                const invalidLink = document.createElement('span');
                invalidLink.className = 'submission-invalid-link';
                invalidLink.textContent = `${link.title} (invalid link)`;
                linkItem.append(invalidLink);
                links.append(linkItem);
                continue;
            }

            if (!['http:', 'https:'].includes(parsedUrl.protocol)
                || !parsedUrl.hostname
                || parsedUrl.username
                || parsedUrl.password) {
                const invalidLink = document.createElement('span');
                invalidLink.className = 'submission-invalid-link';
                invalidLink.textContent = `${link.title} (invalid link)`;
                linkItem.append(invalidLink);
                links.append(linkItem);
                continue;
            }

            externalLink.className = 'submission-external-link';
            externalLink.href = parsedUrl.href;
            externalLink.target = '_blank';
            externalLink.rel = 'noopener noreferrer';
            const externalLinkIcon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
            externalLinkIcon.setAttribute('viewBox', '0 0 24 24');
            externalLinkIcon.setAttribute('aria-hidden', 'true');
            const externalLinkPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
            externalLinkPath.setAttribute('d', 'M14 4h6v6m0-6-9 9M18 13v6a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h6');
            externalLinkIcon.append(externalLinkPath);
            externalLink.append(externalLinkIcon, document.createTextNode(link.title));
            linkItem.append(externalLink);
            links.append(linkItem);
        }

        if (links.childElementCount > 0) {
            entry.append(links);
        }

        if (actions.canReviewSubmission(task, submission)) {
            const reviewActions = document.createElement('div');
            reviewActions.className = 'submission-review-actions';
            reviewActions.setAttribute('role', 'group');
            reviewActions.setAttribute('aria-label', `Review submission from ${getProfileName(submission.profiles)}`);

            for (const [statusValue, statusLabel] of Object.entries({
                in_review: 'In review',
                revision_needed: 'Request changes',
                approved: 'Approve',
            })) {
                const action = document.createElement('button');
                action.type = 'button';
                action.className = 'submission-review-action';
                action.textContent = statusLabel;
                action.setAttribute('aria-pressed', String(submission.status === statusValue));
                action.setAttribute('aria-label', `${statusLabel} submission from ${getProfileName(submission.profiles)}`);
                action.addEventListener('click', () => {
                    void setSubmissionReviewStatus(submission, statusValue, reviewActions);
                });
                reviewActions.append(action);
            }

            entry.append(reviewActions);
        }

        return entry;
    };

    const createSubmissionPanel = (task) => {
        const submissions = [...(task.task_submissions ?? [])]
            .sort((first, second) => new Date(second.submitted_at) - new Date(first.submitted_at));
        const panel = document.createElement('section');
        panel.className = 'submission-panel';
        panel.setAttribute('aria-label', 'Deliverables');

        const heading = document.createElement('h5');
        heading.className = 'submission-panel-heading';
        heading.textContent = `Deliverables (${submissions.length} ${submissions.length === 1 ? 'submission' : 'submissions'})`;
        panel.append(heading);

        if (actions.canSubmitTaskFiles(task)) {
            const form = document.createElement('form');
            form.className = 'submission-upload-form';

            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.multiple = true;
            fileInput.accept = acceptedSubmissionExtensions;
            fileInput.className = 'submission-file-input';
            fileInput.setAttribute('aria-label', `Choose deliverable files for ${task.title}`);

            const linkTitleInput = document.createElement('input');
            linkTitleInput.type = 'text';
            linkTitleInput.maxLength = 160;
            linkTitleInput.placeholder = 'Link title (optional)';
            linkTitleInput.className = 'submission-link-title';
            linkTitleInput.setAttribute('aria-label', `Link title for ${task.title}`);

            const linkUrlInput = document.createElement('input');
            linkUrlInput.type = 'url';
            linkUrlInput.maxLength = 2048;
            linkUrlInput.placeholder = 'Paste a Google Drive, Docs, or other link';
            linkUrlInput.className = 'submission-link-url';
            linkUrlInput.setAttribute('aria-label', `Link URL for ${task.title}`);

            const fileLabel = document.createElement('label');
            fileLabel.className = 'submission-attachment-label';
            fileLabel.textContent = 'Attach files';
            fileLabel.append(fileInput);

            const linkFields = document.createElement('div');
            linkFields.className = 'submission-link-fields';

            const linkTitleLabel = document.createElement('label');
            linkTitleLabel.className = 'submission-attachment-label';
            linkTitleLabel.textContent = 'Link title (optional)';
            linkTitleLabel.append(linkTitleInput);

            const linkLabel = document.createElement('label');
            linkLabel.className = 'submission-attachment-label';
            linkLabel.textContent = 'Link URL';
            linkLabel.append(linkUrlInput);
            linkFields.append(linkTitleLabel, linkLabel);

            const uploadButton = document.createElement('button');
            uploadButton.type = 'submit';
            uploadButton.className = 'submission-upload-button';
            uploadButton.textContent = 'Submit work';

            const hint = document.createElement('small');
            hint.className = 'submission-upload-hint';
            hint.textContent = 'Attach files, add a link, or both. Up to 10 attachments per submission; each file can be up to 25 MB. Previous submissions are kept.';

            form.addEventListener('submit', (event) => {
                event.preventDefault();
                void uploadSubmission(task, fileInput, linkTitleInput, linkUrlInput, uploadButton);
            });

            form.append(fileLabel, linkFields, uploadButton, hint);
            panel.append(form);
        } else {
            const permissionHint = document.createElement('p');
            permissionHint.className = 'submission-empty-message';
            permissionHint.textContent = 'Only task assignees, the task creator, or the project leader can submit work.';
            panel.append(permissionHint);
        }

        if (submissions.length === 0) {
            const emptyMessage = document.createElement('p');
            emptyMessage.className = 'submission-empty-message';
            emptyMessage.textContent = 'No submissions yet.';
            panel.append(emptyMessage);
        } else {
            const submissionList = document.createElement('ol');
            submissionList.className = 'submission-list';
            submissionList.replaceChildren(...submissions.map((submission) => {
                return createSubmissionEntry(task, submission);
            }));
            panel.append(submissionList);
        }

        return panel;
    };

    return { createSubmissionPanel };
};
