import { fetchProjectActivity } from '../services/activityService';
import {
    deleteProjectTask,
    fetchProjectTasks,
    saveProjectTask,
    updateProjectTaskStatus,
} from '../services/taskService';
import {
    downloadTaskSubmissionFile,
    reviewTaskSubmission,
    submitTaskFiles,
} from '../services/submissionService';
import {
    removeProjectMember,
    updateProject,
} from '../services/projectService';
import {
    formatActivityTimestamp,
    formatDeadline,
    formatInviteCode,
    getProfileName,
} from '../utils/format';

export const initializeTaskWorkspace = ({ onRequestProjectDeletion, onProjectsChanged } = {}) => {
    const projectOverview = document.querySelector('#project-overview');
    const projectDetailPanel = document.querySelector('#project-detail-panel');
    const backToProjects = document.querySelector('#back-to-projects');
    const selectedProjectTitle = document.querySelector('#selected-project-title');
    const selectedProjectSubtitle = document.querySelector('#selected-project-subtitle');
    const selectedProjectInvite = document.querySelector('#selected-project-invite');
    const openInviteDialogButton = document.querySelector('#open-invite-dialog');
    const inviteDialog = document.querySelector('#invite-dialog');
    const copyInviteCodeButton = document.querySelector('#copy-invite-code');
    const closeInviteDialogButton = document.querySelector('#close-invite-dialog');
    const inviteCopyMessage = document.querySelector('#invite-copy-message');
    const taskCount = document.querySelector('#task-count');
    const taskStatusFilter = document.querySelector('#task-status-filter');
    const taskViewBoardButton = document.querySelector('#task-view-board');
    const taskViewListButton = document.querySelector('#task-view-list');
    const taskBoard = document.querySelector('#task-board');
    const taskMessage = document.querySelector('#task-message');
    const taskDetailsDialog = document.querySelector('#task-details-dialog');
    const taskDetailsContent = document.querySelector('#task-details-content');
    const taskDetailsMessage = document.querySelector('#task-details-message');
    const closeTaskDetailsButton = document.querySelector('#close-task-details');
    const taskFormDialog = document.querySelector('#task-form-dialog');
    const taskFormMessage = document.querySelector('#task-form-message');
    const closeTaskFormButton = document.querySelector('#close-task-form');
    const taskDeleteDialog = document.querySelector('#task-delete-dialog');
    const taskDeleteTitle = document.querySelector('#task-delete-title');
    const taskDeleteConfirmation = document.querySelector('#task-delete-confirmation');
    const confirmTaskDeleteButton = document.querySelector('#confirm-task-delete');
    const cancelTaskDeleteButton = document.querySelector('#cancel-task-delete');
    const closeTaskDeleteButton = document.querySelector('#close-task-delete');
    const newTaskToggle = document.querySelector('#new-task-toggle');
    const taskFormTitle = document.querySelector('#task-form-title');
    const taskForm = document.querySelector('#task-form');
    const taskTitleInput = document.querySelector('#task-title');
    const taskDueDateInput = document.querySelector('#task-due-date');
    const taskDescriptionInput = document.querySelector('#task-description');
    const taskStatusInput = document.querySelector('#task-status');
    const assigneeOptions = document.querySelector('#assignee-options');
    const saveTaskButton = document.querySelector('#save-task-button');
    const saveTaskLabel = document.querySelector('#save-task-label');
    const cancelTaskForm = document.querySelector('#cancel-task-form');
    const emptyTasks = document.querySelector('#empty-tasks');
    const tasksList = document.querySelector('#tasks-list');
    const tasksTableBody = document.querySelector('#tasks-table-body');
    const activityCount = document.querySelector('#activity-count');
    const activityMessage = document.querySelector('#activity-message');
    const activityList = document.querySelector('#activity-list');
    const projectTasksView = document.querySelector('#project-tasks-view');
    const projectActivityView = document.querySelector('#project-activity-view');
    const projectManageView = document.querySelector('#project-manage-view');
    const projectTasksTab = document.querySelector('#project-tasks-tab');
    const projectActivityTab = document.querySelector('#project-activity-tab');
    const projectManageTab = document.querySelector('#project-manage-tab');
    const manageProjectCourse = document.querySelector('#manage-project-course');
    const manageProjectDeadline = document.querySelector('#manage-project-deadline');
    const manageProjectInvite = document.querySelector('#manage-project-invite');
    const manageMemberCount = document.querySelector('#manage-member-count');
    const manageMembersList = document.querySelector('#manage-members-list');
    const manageTaskCount = document.querySelector('#manage-task-count');
    const manageTasksTableBody = document.querySelector('#manage-tasks-table-body');
    const manageMessage = document.querySelector('#manage-message');
    const projectEditDialog = document.querySelector('#project-edit-dialog');
    const projectEditForm = document.querySelector('#project-edit-form');
    const projectEditMessage = document.querySelector('#project-edit-message');
    const projectEditName = document.querySelector('#edit-project-name');
    const projectEditCourse = document.querySelector('#edit-project-course');
    const projectEditDeadline = document.querySelector('#edit-project-deadline');
    const saveProjectEditButton = document.querySelector('#save-project-edit');
    const memberRemoveDialog = document.querySelector('#member-remove-dialog');
    const memberRemoveName = document.querySelector('#member-remove-name');
    const memberRemoveMessage = document.querySelector('#member-remove-message');
    const confirmMemberRemoveButton = document.querySelector('#confirm-member-remove');
    const taskStatusLabels = {
        not_started: 'Not started',
        in_progress: 'In progress',
        completed: 'Completed',
    };
    const submissionStatusLabels = {
        submitted: 'Submitted',
        in_review: 'In review',
        revision_needed: 'Revision needed',
        approved: 'Approved',
    };
    const acceptedSubmissionExtensions = [
        '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.odt', '.ods', '.odp',
        '.jpg', '.jpeg', '.png', '.gif', '.webp', '.zip', '.txt', '.csv', '.md', '.json',
        '.sql', '.py', '.js', '.ts', '.java', '.c', '.h', '.cpp', '.hpp', '.css',
    ].join(',');
    let selectedProject = null;
    let projectTasks = [];
    let editingTaskId = null;
    let activeTaskDetailsId = null;
    let pendingTaskDeletion = null;
    let pendingMemberRemoval = null;
    let currentUser = null;
    let taskViewMode = 'board';

    const setTaskMessage = (message, isError = false) => {
        taskMessage.textContent = message;
        taskMessage.classList.toggle('is-error', isError);
        taskDetailsMessage.textContent = message;
        taskDetailsMessage.classList.toggle('is-error', isError);

        if (!projectManageView.hidden) {
            manageMessage.textContent = message;
            manageMessage.classList.toggle('is-error', isError);
        }
    };

    const setTaskFormMessage = (message, isError = false) => {
        taskFormMessage.textContent = message;
        taskFormMessage.classList.toggle('is-error', isError);
    };

    const isProjectLeader = () => {
        return selectedProject?.project_members?.some((membership) => {
            return membership.user_id === currentUser?.id && membership.role === 'leader';
        }) ?? false;
    };

    const canManageTask = (task) => {
        return isProjectLeader() || task.created_by === currentUser?.id;
    };

    const canUpdateTaskStatus = (task) => {
        return isProjectLeader()
            || (task.task_assignees ?? []).some((assignment) => assignment.user_id === currentUser?.id);
    };

    const canSubmitTaskFiles = (task) => {
        return isProjectLeader()
            || task.created_by === currentUser?.id
            || (task.task_assignees ?? []).some((assignment) => assignment.user_id === currentUser?.id);
    };

    const canReviewSubmission = (task, submission) => {
        if (!currentUser || submission.submitted_by === currentUser.id) {
            return false;
        }

        return isProjectLeader()
            || task.created_by === currentUser.id
            || (task.task_assignees ?? []).some((assignment) => assignment.user_id === currentUser.id);
    };

    const populateAssigneeOptions = (project, selectedUserIds = []) => {
        assigneeOptions.replaceChildren();

        for (const membership of project.project_members ?? []) {
            const label = document.createElement('label');
            label.className = 'assignee-option';

            const checkbox = document.createElement('input');
            checkbox.type = 'checkbox';
            checkbox.value = membership.user_id;
            checkbox.checked = selectedUserIds.includes(membership.user_id);

            const name = document.createElement('span');
            name.textContent = getProfileName(membership.profiles);

            label.append(checkbox, name);
            assigneeOptions.append(label);
        }
    };

    const setManageMessage = (message, isError = false) => {
        manageMessage.textContent = message;
        manageMessage.classList.toggle('is-error', isError);
    };

    const renderManageProject = () => {
        if (!selectedProject) {
            return;
        }

        manageProjectCourse.textContent = selectedProject.course_code || 'Not set';
        manageProjectDeadline.textContent = selectedProject.final_deadline
            ? formatDeadline(selectedProject.final_deadline)
            : 'No deadline';
        manageProjectInvite.textContent = formatInviteCode(selectedProject.invite_code);

        const members = selectedProject.project_members ?? [];
        manageMemberCount.textContent = `${members.length} ${members.length === 1 ? 'member' : 'members'}`;
        manageMembersList.replaceChildren();

        if (members.length === 0) {
            const emptyMessage = document.createElement('li');
            emptyMessage.className = 'manage-members-empty';
            emptyMessage.textContent = 'No members yet.';
            manageMembersList.append(emptyMessage);
        }

        for (const membership of members) {
            const item = document.createElement('li');
            item.className = 'manage-member';

            const memberInfo = document.createElement('div');
            memberInfo.className = 'manage-member-info';

            const memberName = document.createElement('span');
            memberName.className = 'manage-member-name';
            memberName.textContent = getProfileName(membership.profiles);

            const memberRole = document.createElement('span');
            memberRole.className = membership.role === 'leader'
                ? 'manage-member-role is-leader'
                : 'manage-member-role';
            memberRole.textContent = membership.role === 'leader' ? 'Leader' : 'Member';
            memberInfo.append(memberName, memberRole);
            item.append(memberInfo);

            if (membership.role === 'member' && membership.user_id !== currentUser?.id) {
                const removeButton = document.createElement('button');
                removeButton.type = 'button';
                removeButton.className = 'manage-remove-member';
                removeButton.textContent = 'Remove';
                removeButton.setAttribute('aria-label', `Remove ${getProfileName(membership.profiles)} from project`);
                removeButton.addEventListener('click', () => {
                    pendingMemberRemoval = membership;
                    memberRemoveName.textContent = getProfileName(membership.profiles);
                    memberRemoveMessage.textContent = '';
                    memberRemoveMessage.classList.remove('is-error');
                    confirmMemberRemoveButton.disabled = false;
                    memberRemoveDialog.showModal();
                });
                item.append(removeButton);
            }

            manageMembersList.append(item);
        }
    };

    const closeProjectEditDialog = () => {
        if (projectEditDialog.open) {
            projectEditDialog.close();
        }

        projectEditForm.reset();
        projectEditMessage.textContent = '';
        projectEditMessage.classList.remove('is-error');
    };

    const openProjectEditDialog = () => {
        if (!selectedProject || !isProjectLeader()) {
            return;
        }

        projectEditName.value = selectedProject.name;
        projectEditCourse.value = selectedProject.course_code ?? '';
        projectEditDeadline.value = selectedProject.final_deadline ?? '';
        projectEditMessage.textContent = '';
        projectEditMessage.classList.remove('is-error');
        projectEditDialog.showModal();
        projectEditName.focus();
    };

    const closeMemberRemoveDialog = () => {
        pendingMemberRemoval = null;
        memberRemoveMessage.textContent = '';
        memberRemoveMessage.classList.remove('is-error');

        if (memberRemoveDialog.open) {
            memberRemoveDialog.close();
        }
    };

    const closeTaskForm = () => {
        if (taskFormDialog.open) {
            taskFormDialog.close();
        }

        taskForm.reset();
        editingTaskId = null;
        setTaskFormMessage('');
    };

    const openTaskForm = (task = null) => {
        if (!selectedProject) {
            return;
        }

        closeTaskDetails();
        editingTaskId = task?.id ?? null;
        taskForm.reset();
        taskFormTitle.textContent = task ? 'Edit task' : 'Create a task';
        saveTaskLabel.textContent = task ? 'Save changes' : 'Create task';
        taskTitleInput.value = task?.title ?? '';
        taskDueDateInput.value = task?.due_date ?? '';
        taskDescriptionInput.value = task?.description ?? '';
        taskStatusInput.value = task?.status ?? 'not_started';

        const selectedUserIds = (task?.task_assignees ?? []).map((assignment) => assignment.user_id);
        populateAssigneeOptions(selectedProject, selectedUserIds);
        setTaskFormMessage('');
        taskFormDialog.showModal();
        taskTitleInput.focus();
    };

    const updateTaskStatus = async (task, statusControl) => {
        const previousStatus = task.status;
        const nextStatus = statusControl.value;
        statusControl.disabled = true;
        setTaskMessage('');

        try {
            const { error } = await updateProjectTaskStatus(task.id, nextStatus);

            if (error) {
                throw error;
            }

            if (await loadTasks()) {
                setTaskMessage('Task status updated.');
            }
            await loadActivity();
        } catch (error) {
            statusControl.value = previousStatus;
            statusControl.className = `task-status task-status-${previousStatus} task-status-control`;
            setTaskMessage(
                error instanceof Error ? error.message : 'We could not update that task status. Please try again.',
                true,
            );
        } finally {
            statusControl.disabled = false;
        }
    };

    const uploadSubmission = async (task, fileInput, linkTitleInput, linkUrlInput, submitButton) => {
        const files = fileInput.files;

        if (!currentUser) {
            setTaskMessage('Sign in before submitting work.', true);
            return;
        }

        submitButton.disabled = true;
        setTaskMessage('');

        try {
            await submitTaskFiles(
                task.id,
                currentUser.id,
                files,
                linkTitleInput.value,
                linkUrlInput.value,
            );
            fileInput.value = '';
            linkTitleInput.value = '';
            linkUrlInput.value = '';

            if (await loadTasks()) {
                setTaskMessage('Your work was submitted.');
            }
            await loadActivity();
        } catch (error) {
            setTaskMessage(
                error instanceof Error ? error.message : 'We could not upload your submission. Please try again.',
                true,
            );
        } finally {
            submitButton.disabled = false;
        }
    };

    const downloadSubmissionFile = async (file, downloadButton) => {
        downloadButton.disabled = true;
        setTaskMessage('');

        try {
            const fileBlob = await downloadTaskSubmissionFile(file.storage_path);
            const downloadUrl = URL.createObjectURL(fileBlob);
            const link = document.createElement('a');
            link.href = downloadUrl;
            link.download = file.file_name;
            document.body.append(link);
            link.click();
            link.remove();
            window.setTimeout(() => URL.revokeObjectURL(downloadUrl), 1000);
        } catch (error) {
            setTaskMessage(
                error instanceof Error ? error.message : 'We could not download that file. Please try again.',
                true,
            );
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
        setTaskMessage('');

        try {
            const { error } = await reviewTaskSubmission(submission.id, nextStatus);

            if (error) {
                throw new Error(error.message);
            }

            if (await loadTasks()) {
                setTaskMessage('Submission review status updated.');
            }
            await loadActivity();
        } catch (error) {
            setTaskMessage(
                error instanceof Error ? error.message : 'We could not update the review status. Please try again.',
                true,
            );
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

        if (canReviewSubmission(task, submission)) {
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

        if (canSubmitTaskFiles(task)) {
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

    const createTaskStatusControl = (task, editable = true) => {
        if (!editable || !canUpdateTaskStatus(task)) {
            const status = document.createElement('span');
            status.className = `task-status task-status-${task.status}`;
            status.textContent = taskStatusLabels[task.status] ?? task.status;

            return status;
        }

        const status = document.createElement('select');
        status.className = `task-status task-status-${task.status} task-status-control`;
        status.setAttribute('aria-label', `Update status for ${task.title}`);

        for (const [statusValue, statusLabel] of Object.entries(taskStatusLabels)) {
            const option = document.createElement('option');
            option.value = statusValue;
            option.textContent = statusLabel;
            status.append(option);
        }

        status.value = task.status;
        status.addEventListener('change', () => {
            status.className = `task-status task-status-${status.value} task-status-control`;
            void updateTaskStatus(task, status);
        });

        return status;
    };

    const renderTaskDetails = () => {
        const task = projectTasks.find((projectTask) => projectTask.id === activeTaskDetailsId);

        if (!task) {
            closeTaskDetails();
            return;
        }

        taskDetailsContent.replaceChildren(createTaskCard(task, {
            showActions: false,
            showSubmissions: true,
            interactive: false,
        }));
    };

    const openTaskDetails = (task) => {
        activeTaskDetailsId = task.id;
        setTaskMessage('');
        renderTaskDetails();
        taskDetailsDialog.showModal();
    };

    const closeTaskDetails = () => {
        activeTaskDetailsId = null;

        if (taskDetailsDialog.open) {
            taskDetailsDialog.close();
        }
    };

    const createTaskActionsMenu = (task) => {
        const menu = document.createElement('details');
        menu.className = 'task-actions-menu';
        menu.dataset.taskActionsMenu = '';

        const trigger = document.createElement('summary');
        trigger.setAttribute('aria-label', `Actions for ${task.title}`);
        trigger.title = `Actions for ${task.title}`;
        const icon = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
        icon.setAttribute('viewBox', '0 0 24 24');
        icon.setAttribute('aria-hidden', 'true');

        for (const y of [5, 12, 19]) {
            const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            dot.setAttribute('cx', '12');
            dot.setAttribute('cy', String(y));
            dot.setAttribute('r', '1.7');
            icon.append(dot);
        }

        trigger.append(icon);

        const menuItems = document.createElement('div');
        menuItems.className = 'task-actions-menu-items';

        const editButton = document.createElement('button');
        editButton.type = 'button';
        editButton.textContent = 'Edit task';
        editButton.addEventListener('click', () => {
            menu.open = false;
            openTaskForm(task);
        });

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'delete-task-button';
        deleteButton.textContent = (task.task_submissions ?? []).length > 0
            ? 'Cannot delete: submissions exist'
            : 'Delete task';
        if ((task.task_submissions ?? []).length > 0) {
            deleteButton.disabled = true;
            deleteButton.title = 'This task has submission history and cannot be deleted.';
        }
        deleteButton.addEventListener('click', () => {
            menu.open = false;
            requestTaskDeletion(task, deleteButton);
        });

        menuItems.append(editButton, deleteButton);
        menu.append(trigger, menuItems);
        return menu;
    };

    const createTaskCard = (task, {
        showActions = true,
        showSubmissions = false,
        interactive = true,
    } = {}) => {
        const card = document.createElement('article');
        card.className = 'task-card';

        const header = document.createElement('div');
        header.className = 'task-card-header';

        const title = document.createElement('h4');
        title.className = 'task-card-title';
        if (interactive) {
            const titleButton = document.createElement('button');
            titleButton.type = 'button';
            titleButton.className = 'task-card-title-button';
            titleButton.textContent = task.title;
            titleButton.setAttribute('aria-haspopup', 'dialog');
            titleButton.addEventListener('click', () => openTaskDetails(task));
            title.append(titleButton);
        } else {
            title.id = 'task-details-title';
            title.textContent = task.title;
        }

        const status = createTaskStatusControl(task, interactive);

        header.append(title, status);

        if (showActions && interactive && canManageTask(task)) {
            const actions = document.createElement('div');
            actions.className = 'task-card-actions';
            actions.append(createTaskActionsMenu(task));
            header.append(actions);
        }

        card.append(header);

        if (task.description) {
            const description = document.createElement('p');
            description.className = 'task-card-description';
            description.textContent = task.description;
            card.append(description);
        }

        const meta = document.createElement('div');
        meta.className = 'task-card-meta';
        const dueDate = document.createElement('span');
        dueDate.textContent = task.due_date ? formatDeadline(task.due_date) : 'No due date';
        meta.append(dueDate);
        card.append(meta);

        const assignees = task.task_assignees ?? [];

        if (assignees.length > 0) {
            const assigneeNames = document.createElement('p');
            assigneeNames.className = 'task-card-assignees';
            assigneeNames.textContent = `Assigned to ${assignees.map((assignment) => getProfileName(assignment.profiles)).join(', ')}`;
            card.append(assigneeNames);
        }

        if (showSubmissions) {
            card.append(createSubmissionPanel(task));
        }

        if (interactive) {
            card.addEventListener('click', (event) => {
                if (event.target.closest('button, input, select, a, summary, details, label, textarea')) {
                    return;
                }

                openTaskDetails(task);
            });
        }

        return card;
    };

    const createTaskTableRow = (task) => {
        const row = document.createElement('tr');

        const titleCell = document.createElement('th');
        titleCell.scope = 'row';
        const taskTitleButton = document.createElement('button');
        taskTitleButton.type = 'button';
        taskTitleButton.className = 'task-table-title-button';
        taskTitleButton.textContent = task.title;
        taskTitleButton.setAttribute('aria-haspopup', 'dialog');
        taskTitleButton.addEventListener('click', () => openTaskDetails(task));
        titleCell.append(taskTitleButton);

        const assignedCell = document.createElement('td');
        const assignees = task.task_assignees ?? [];
        assignedCell.textContent = assignees.length > 0
            ? assignees.map((assignment) => getProfileName(assignment.profiles)).join(', ')
            : 'Unassigned';

        const statusCell = document.createElement('td');
        statusCell.append(createTaskStatusControl(task));

        const dueCell = document.createElement('td');
        dueCell.textContent = task.due_date
            ? new Intl.DateTimeFormat(undefined, { month: 'short', day: 'numeric' })
                .format(new Date(`${task.due_date}T00:00:00`))
            : '—';

        const submissionCell = document.createElement('td');
        const submissionCount = task.task_submissions?.length ?? 0;
        submissionCell.textContent = `${submissionCount} ${submissionCount === 1 ? 'submission' : 'submissions'}`;

        const actionsCell = document.createElement('td');
        actionsCell.className = 'task-table-actions';

        const viewButton = document.createElement('button');
        viewButton.type = 'button';
        viewButton.className = 'task-table-action';
        viewButton.textContent = 'View';
        viewButton.setAttribute('aria-haspopup', 'dialog');
        viewButton.addEventListener('click', () => openTaskDetails(task));
        actionsCell.append(viewButton);

        if (canManageTask(task)) {
            actionsCell.append(createTaskActionsMenu(task));
        }

        row.addEventListener('click', (event) => {
            if (event.target.closest('button, input, select, a, textarea, label, details, summary')) {
                return;
            }

            openTaskDetails(task);
        });

        row.append(titleCell, assignedCell, statusCell, dueCell, submissionCell, actionsCell);

        return [row];
    };

    const createTaskBoardColumn = (statusValue, statusLabel, tasks) => {
        const column = document.createElement('section');
        column.className = `task-board-column task-board-column-${statusValue}`;

        const heading = document.createElement('div');
        heading.className = 'task-board-heading';

        const title = document.createElement('h4');
        title.textContent = statusLabel;

        const count = document.createElement('span');
        count.textContent = String(tasks.length);
        heading.append(title, count);

        const cards = document.createElement('div');
        cards.className = 'task-board-cards';
        cards.replaceChildren(...tasks.map(createTaskCard));
        column.append(heading, cards);

        return column;
    };

    const renderTasks = () => {
        const filter = taskStatusFilter.value;
        const visibleTasks = filter === 'all'
            ? projectTasks
            : projectTasks.filter((task) => task.status === filter);

        taskCount.textContent = `${projectTasks.length} ${projectTasks.length === 1 ? 'task' : 'tasks'}`;
        emptyTasks.hidden = visibleTasks.length > 0;
        taskBoard.hidden = visibleTasks.length === 0 || taskViewMode !== 'board';
        tasksList.hidden = visibleTasks.length === 0 || taskViewMode !== 'list';
        tasksTableBody.replaceChildren(...visibleTasks.flatMap(createTaskTableRow));
        manageTaskCount.textContent = `${projectTasks.length} ${projectTasks.length === 1 ? 'task' : 'tasks'}`;
        const manageTaskRows = projectTasks.flatMap(createTaskTableRow);

        if (manageTaskRows.length === 0) {
            const emptyRow = document.createElement('tr');
            const emptyCell = document.createElement('td');
            emptyCell.colSpan = 6;
            emptyCell.className = 'manage-tasks-empty';
            emptyCell.textContent = 'No tasks yet. Create a task to get started.';
            emptyRow.append(emptyCell);
            manageTaskRows.push(emptyRow);
        }

        manageTasksTableBody.replaceChildren(...manageTaskRows);
        taskBoard.replaceChildren(...Object.entries(taskStatusLabels).map(([statusValue, statusLabel]) => {
            const statusTasks = visibleTasks.filter((task) => task.status === statusValue);

            return createTaskBoardColumn(statusValue, statusLabel, statusTasks);
        }));

        if (taskDetailsDialog.open) {
            renderTaskDetails();
        }

        if (visibleTasks.length === 0) {
            const title = emptyTasks.querySelector('h4');
            const description = emptyTasks.querySelector('p');
            const noTasksExist = projectTasks.length === 0;

            title.textContent = noTasksExist ? 'No tasks yet' : 'No matching tasks';
            description.textContent = noTasksExist
                ? 'Create the first task and assign responsibility to your teammates.'
                : 'Try a different status filter.';
        }
    };

    const formatActivityMessage = (activity) => {
        const actorName = getProfileName(activity.profiles);

        if (activity.event_type === 'task_created') {
            return `${actorName} created “${activity.task_title}”.`;
        }

        if (activity.event_type === 'task_deleted') {
            return `${actorName} deleted “${activity.task_title}”.`;
        }

        const changes = activity.changes ?? {};

        if (activity.event_type === 'submission_uploaded') {
            const fileCount = changes.file_count ?? 0;
            const linkCount = changes.link_count ?? 0;
            const attachmentCount = fileCount + linkCount;
            const attachmentSummary = [
                fileCount > 0 ? `${fileCount} ${fileCount === 1 ? 'file' : 'files'}` : null,
                linkCount > 0 ? `${linkCount} ${linkCount === 1 ? 'link' : 'links'}` : null,
            ].filter(Boolean).join(' and ');

            return `${actorName} submitted ${attachmentSummary || `${attachmentCount} attachments`} for “${activity.task_title}”.`;
        }

        if (activity.event_type === 'submission_reviewed') {
            const nextStatus = submissionStatusLabels[changes.status?.to] ?? changes.status?.to;

            return `${actorName} set a submission to ${nextStatus ?? 'for review'} for “${activity.task_title}”.`;
        }

        const descriptions = [];

        if (changes.title) {
            descriptions.push('renamed the task');
        }

        if (changes.status) {
            const previousStatus = taskStatusLabels[changes.status.from] ?? changes.status.from;
            const nextStatus = taskStatusLabels[changes.status.to] ?? changes.status.to;
            descriptions.push(`changed status from ${previousStatus} to ${nextStatus}`);
        }

        if (changes.description) {
            descriptions.push('updated the description');
        }

        if (changes.due_date) {
            descriptions.push('updated the due date');
        }

        const addedAssignees = changes.assignees_added?.length ?? 0;
        const removedAssignees = changes.assignees_removed?.length ?? 0;

        if (addedAssignees > 0) {
            descriptions.push(`assigned ${addedAssignees} ${addedAssignees === 1 ? 'member' : 'members'}`);
        }

        if (removedAssignees > 0) {
            descriptions.push(`unassigned ${removedAssignees} ${removedAssignees === 1 ? 'member' : 'members'}`);
        }

        const changeDescription = descriptions.length > 0 ? descriptions.join(', ') : 'updated';

        return `${actorName} ${changeDescription} “${activity.task_title}”.`;
    };

    const renderActivity = (activities) => {
        activityCount.textContent = `${activities.length} ${activities.length === 1 ? 'update' : 'updates'}`;
        activityList.replaceChildren();

        if (activities.length === 0) {
            activityMessage.textContent = 'No activity yet. Task updates will appear here.';
            return;
        }

        activityMessage.textContent = '';
        activityMessage.classList.remove('is-error');
        activityList.replaceChildren(...activities.map((activity) => {
            const item = document.createElement('li');
            item.className = 'activity-item';

            const description = document.createElement('p');
            description.className = 'activity-description';
            description.textContent = formatActivityMessage(activity);

            const timestamp = document.createElement('time');
            timestamp.className = 'activity-timestamp';
            timestamp.dateTime = activity.created_at;
            timestamp.textContent = formatActivityTimestamp(activity.created_at);

            item.append(description, timestamp);

            return item;
        }));
    };

    const loadActivity = async () => {
        if (!selectedProject) {
            return;
        }

        activityMessage.textContent = 'Loading activity...';
        activityMessage.classList.remove('is-error');
        activityCount.textContent = '';
        activityList.replaceChildren();

        try {
            const activities = await fetchProjectActivity(selectedProject.id);
            renderActivity(activities);
        } catch (error) {
            activityMessage.textContent = error instanceof Error
                ? `We could not load project activity: ${error.message}`
                : 'We could not load project activity. Please try again.';
            activityMessage.classList.add('is-error');
            activityCount.textContent = '';
        }
    };

    const loadTasks = async () => {
        if (!selectedProject) {
            return false;
        }

        setTaskMessage('');
        emptyTasks.hidden = true;

        try {
            projectTasks = await fetchProjectTasks(selectedProject.id);
            renderTasks();

            return true;
        } catch (error) {
            setTaskMessage(
                error instanceof Error ? error.message : 'We could not load tasks. Please try again.',
                true,
            );

            return false;
        }
    };

    const openProject = async (project) => {
        selectedProject = project;
        projectOverview.hidden = true;
        projectDetailPanel.hidden = false;
        projectManageTab.hidden = !isProjectLeader();
        selectedProjectTitle.textContent = project.name;
        selectedProjectSubtitle.textContent = [
            project.course_code || 'Group project',
            formatDeadline(project.final_deadline),
        ].join(' · ');
        selectedProjectInvite.textContent = formatInviteCode(project.invite_code);
        renderManageProject();
        setManageMessage('');
        taskStatusFilter.value = 'all';
        setProjectSection('tasks');
        closeTaskForm();
        populateAssigneeOptions(project);
        await Promise.all([loadTasks(), loadActivity()]);
    };

    const closeProject = () => {
        closeTaskDetails();
        closeTaskForm();
        closeProjectEditDialog();
        closeMemberRemoveDialog();
        pendingTaskDeletion = null;
        if (taskDeleteDialog.open) {
            taskDeleteDialog.close();
        }
        projectDetailPanel.hidden = true;
        projectOverview.hidden = false;
        projectManageTab.hidden = true;
        selectedProject = null;
        projectTasks = [];
        taskBoard.replaceChildren();
        taskBoard.hidden = true;
        tasksTableBody.replaceChildren();
        manageTasksTableBody.replaceChildren();
        manageMembersList.replaceChildren();
        tasksList.hidden = true;
        taskCount.textContent = '';
        emptyTasks.hidden = true;
        activityList.replaceChildren();
        activityCount.textContent = '';
        activityMessage.textContent = 'No activity yet.';
        setManageMessage('');
        setTaskMessage('');
        setProjectSection('tasks');
    };

    const setProjectSection = (section) => {
        const activeSection = section === 'activity'
            ? 'activity'
            : section === 'manage' && isProjectLeader()
                ? 'manage'
                : 'tasks';
        const showTasks = activeSection === 'tasks';
        const showActivity = activeSection === 'activity';
        const showManage = activeSection === 'manage';
        projectTasksView.hidden = !showTasks;
        projectActivityView.hidden = !showActivity;
        projectManageView.hidden = !showManage;
        projectTasksTab.classList.toggle('is-active', showTasks);
        projectActivityTab.classList.toggle('is-active', showActivity);
        projectManageTab.classList.toggle('is-active', showManage);
        projectTasksTab.setAttribute('aria-selected', String(showTasks));
        projectActivityTab.setAttribute('aria-selected', String(showActivity));
        projectManageTab.setAttribute('aria-selected', String(showManage));
    };

    const setTaskViewMode = (mode) => {
        taskViewMode = mode;
        taskViewBoardButton.classList.toggle('is-active', mode === 'board');
        taskViewListButton.classList.toggle('is-active', mode === 'list');
        taskViewBoardButton.setAttribute('aria-pressed', String(mode === 'board'));
        taskViewListButton.setAttribute('aria-pressed', String(mode === 'list'));
        renderTasks();
    };

    const copyInviteCode = async () => {
        inviteCopyMessage.textContent = '';
        inviteCopyMessage.classList.remove('is-error');

        if (!navigator.clipboard?.writeText) {
            inviteCopyMessage.textContent = 'Clipboard access is unavailable. Select and copy the code instead.';
            inviteCopyMessage.classList.add('is-error');
            return;
        }

        copyInviteCodeButton.disabled = true;

        try {
            await navigator.clipboard.writeText(selectedProjectInvite.textContent);
            inviteCopyMessage.textContent = 'Invite code copied.';
        } catch (error) {
            inviteCopyMessage.textContent = error instanceof Error
                ? `Could not copy the invite code: ${error.message}`
                : 'Could not copy the invite code. Select and copy it instead.';
            inviteCopyMessage.classList.add('is-error');
        } finally {
            copyInviteCodeButton.disabled = false;
        }
    };

    const requestTaskDeletion = (task, button) => {
        pendingTaskDeletion = { task, button };
        taskDeleteTitle.textContent = task.title;
        taskDeleteConfirmation.value = '';
        confirmTaskDeleteButton.disabled = true;
        taskDeleteDialog.showModal();
        taskDeleteConfirmation.focus();
    };

    const deleteTask = async (task, button) => {
        button.disabled = true;
        setTaskMessage('');

        try {
            const { error } = await deleteProjectTask(task.id);

            if (error) {
                throw error;
            }

            if (await loadTasks()) {
                setTaskMessage('Task deleted.');
            }
            await loadActivity();
        } catch (error) {
            setTaskMessage(
                error instanceof Error ? error.message : 'We could not delete that task. Please try again.',
                true,
            );
        } finally {
            button.disabled = false;
        }
    };

    backToProjects.addEventListener('click', closeProject);
    closeTaskDetailsButton.addEventListener('click', closeTaskDetails);
    taskDetailsDialog.addEventListener('close', () => {
        activeTaskDetailsId = null;
    });
    taskDetailsDialog.addEventListener('click', (event) => {
        if (event.target === taskDetailsDialog) {
            closeTaskDetails();
        }
    });
    closeTaskFormButton.addEventListener('click', closeTaskForm);
    cancelTaskForm.addEventListener('click', closeTaskForm);
    taskFormDialog.addEventListener('close', () => {
        taskForm.reset();
        editingTaskId = null;
        setTaskFormMessage('');
    });
    taskFormDialog.addEventListener('click', (event) => {
        if (event.target === taskFormDialog) {
            closeTaskForm();
        }
    });
    const closeTaskDeleteDialog = () => {
        pendingTaskDeletion = null;
        taskDeleteConfirmation.value = '';
        confirmTaskDeleteButton.disabled = true;
        taskDeleteDialog.close();
    };
    taskDeleteConfirmation.addEventListener('input', () => {
        confirmTaskDeleteButton.disabled = taskDeleteConfirmation.value !== 'DELETE';
    });
    cancelTaskDeleteButton.addEventListener('click', closeTaskDeleteDialog);
    closeTaskDeleteButton.addEventListener('click', closeTaskDeleteDialog);
    confirmTaskDeleteButton.addEventListener('click', () => {
        if (taskDeleteConfirmation.value !== 'DELETE') {
            return;
        }

        const pendingDeletion = pendingTaskDeletion;
        pendingTaskDeletion = null;
        taskDeleteConfirmation.value = '';
        taskDeleteDialog.close();

        if (pendingDeletion) {
            void deleteTask(pendingDeletion.task, pendingDeletion.button);
        }
    });
    taskDeleteDialog.addEventListener('click', (event) => {
        if (event.target === taskDeleteDialog) {
            closeTaskDeleteDialog();
        }
    });
    taskDeleteDialog.addEventListener('close', () => {
        pendingTaskDeletion = null;
        taskDeleteConfirmation.value = '';
        confirmTaskDeleteButton.disabled = true;
    });
    document.addEventListener('click', (event) => {
        document.querySelectorAll('[data-task-actions-menu][open]').forEach((menu) => {
            if (!menu.contains(event.target)) {
                menu.open = false;
            }
        });
    });
    openInviteDialogButton.addEventListener('click', () => {
        inviteCopyMessage.textContent = '';
        inviteCopyMessage.classList.remove('is-error');
        inviteDialog.showModal();
    });
    copyInviteCodeButton.addEventListener('click', () => {
        void copyInviteCode();
    });
    closeInviteDialogButton.addEventListener('click', () => inviteDialog.close());
    projectTasksTab.addEventListener('click', () => setProjectSection('tasks'));
    projectActivityTab.addEventListener('click', () => setProjectSection('activity'));
    projectManageTab.addEventListener('click', () => setProjectSection('manage'));
    taskViewBoardButton.addEventListener('click', () => setTaskViewMode('board'));
    taskViewListButton.addEventListener('click', () => setTaskViewMode('list'));
    document.querySelector('#edit-project-button').addEventListener('click', openProjectEditDialog);
    document.querySelector('#manage-delete-project-button').addEventListener('click', () => {
        if (selectedProject && isProjectLeader()) {
            onRequestProjectDeletion?.(selectedProject, closeProject);
        }
    });
    document.querySelector('#manage-invite-button').addEventListener('click', () => {
        inviteCopyMessage.textContent = '';
        inviteCopyMessage.classList.remove('is-error');
        inviteDialog.showModal();
    });
    document.querySelector('#manage-new-task-button').addEventListener('click', () => openTaskForm());
    document.querySelector('#close-project-edit').addEventListener('click', closeProjectEditDialog);
    document.querySelector('#cancel-project-edit').addEventListener('click', closeProjectEditDialog);
    projectEditDialog.addEventListener('close', () => {
        projectEditForm.reset();
        projectEditMessage.textContent = '';
        projectEditMessage.classList.remove('is-error');
    });
    projectEditDialog.addEventListener('click', (event) => {
        if (event.target === projectEditDialog) {
            closeProjectEditDialog();
        }
    });
    projectEditForm.addEventListener('submit', async (event) => {
        event.preventDefault();

        if (!selectedProject || !isProjectLeader()) {
            return;
        }

        const name = projectEditName.value.trim();

        if (!name) {
            projectEditMessage.textContent = 'Enter a project name before saving.';
            projectEditMessage.classList.add('is-error');
            return;
        }

        saveProjectEditButton.disabled = true;
        saveProjectEditButton.textContent = 'Saving...';
        projectEditMessage.textContent = '';
        projectEditMessage.classList.remove('is-error');

        try {
            const { data, error } = await updateProject(selectedProject.id, {
                name,
                courseCode: projectEditCourse.value.trim() || null,
                finalDeadline: projectEditDeadline.value || null,
            });

            if (error) {
                throw error;
            }

            selectedProject = { ...selectedProject, ...data };
            selectedProjectTitle.textContent = selectedProject.name;
            selectedProjectSubtitle.textContent = [
                selectedProject.course_code || 'Group project',
                formatDeadline(selectedProject.final_deadline),
            ].join(' · ');
            renderManageProject();
            projectEditDialog.close();
            setManageMessage('Project details updated.');
            void onProjectsChanged?.();
        } catch (error) {
            projectEditMessage.textContent = error instanceof Error
                ? error.message
                : 'We could not update the project. Please try again.';
            projectEditMessage.classList.add('is-error');
        } finally {
            saveProjectEditButton.disabled = false;
            saveProjectEditButton.textContent = 'Save changes';
        }
    });
    document.querySelector('#close-member-remove').addEventListener('click', closeMemberRemoveDialog);
    document.querySelector('#cancel-member-remove').addEventListener('click', closeMemberRemoveDialog);
    memberRemoveDialog.addEventListener('click', (event) => {
        if (event.target === memberRemoveDialog) {
            closeMemberRemoveDialog();
        }
    });
    memberRemoveDialog.addEventListener('close', () => {
        pendingMemberRemoval = null;
        memberRemoveMessage.textContent = '';
        memberRemoveMessage.classList.remove('is-error');
        confirmMemberRemoveButton.disabled = false;
        confirmMemberRemoveButton.textContent = 'Remove member';
    });
    confirmMemberRemoveButton.addEventListener('click', async () => {
        if (!selectedProject || !pendingMemberRemoval || !isProjectLeader()) {
            return;
        }

        const member = pendingMemberRemoval;
        const memberName = getProfileName(member.profiles);
        confirmMemberRemoveButton.disabled = true;
        confirmMemberRemoveButton.textContent = 'Removing...';
        memberRemoveMessage.textContent = '';
        memberRemoveMessage.classList.remove('is-error');

        try {
            const { error } = await removeProjectMember(selectedProject.id, member.user_id);

            if (error) {
                throw error;
            }

            selectedProject = {
                ...selectedProject,
                project_members: (selectedProject.project_members ?? []).filter((membership) => {
                    return membership.user_id !== member.user_id;
                }),
            };
            populateAssigneeOptions(selectedProject);
            renderManageProject();
            closeMemberRemoveDialog();
            setManageMessage(`${memberName} was removed from the project.`);
            await loadTasks();
            void onProjectsChanged?.();
        } catch (error) {
            memberRemoveMessage.textContent = error instanceof Error
                ? error.message
                : 'We could not remove this member. Please try again.';
            memberRemoveMessage.classList.add('is-error');
        } finally {
            confirmMemberRemoveButton.disabled = false;
            confirmMemberRemoveButton.textContent = 'Remove member';
        }
    });

    newTaskToggle.addEventListener('click', () => {
        if (!taskFormDialog.open) {
            openTaskForm();
        } else {
            closeTaskForm();
        }
    });

    taskStatusFilter.addEventListener('change', renderTasks);

    taskForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const title = taskTitleInput.value.trim();

        if (!selectedProject || !title) {
            setTaskFormMessage('Enter a task title before saving.', true);
            return;
        }

        const taskId = editingTaskId;
        const successMessage = taskId ? 'Task updated.' : 'Task created.';
        saveTaskButton.disabled = true;
        saveTaskLabel.textContent = 'Saving...';
        setTaskFormMessage('');

        try {
            const { error } = await saveProjectTask({
                id: taskId,
                projectId: selectedProject.id,
                title,
                description: taskDescriptionInput.value,
                dueDate: taskDueDateInput.value || null,
                status: taskStatusInput.value,
                assigneeIds: Array.from(
                    assigneeOptions.querySelectorAll('input:checked'),
                    (checkbox) => checkbox.value,
                ),
            });

            if (error) {
                throw error;
            }

            closeTaskForm();

            if (await loadTasks()) {
                setTaskMessage(successMessage);
            }
            await loadActivity();
        } catch (error) {
            setTaskFormMessage(
                error instanceof Error ? error.message : 'We could not save that task. Please try again.',
                true,
            );
        } finally {
            saveTaskButton.disabled = false;
            saveTaskLabel.textContent = taskId ? 'Save changes' : 'Create task';
        }
    });

    return {
        setUser(user) {
            currentUser = user;
        },
        openProject,
        openTask(taskId) {
            const task = projectTasks.find((projectTask) => projectTask.id === taskId);

            if (!task) {
                return false;
            }

            openTaskDetails(task);
            return true;
        },
        closeProject,
    };
};
