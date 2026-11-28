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
import { formatActivityTimestamp, formatDeadline, getProfileName } from '../utils/format';

export const initializeTaskWorkspace = () => {
    const projectOverview = document.querySelector('#project-overview');
    const projectDetailPanel = document.querySelector('#project-detail-panel');
    const backToProjects = document.querySelector('#back-to-projects');
    const selectedProjectTitle = document.querySelector('#selected-project-title');
    const selectedProjectSubtitle = document.querySelector('#selected-project-subtitle');
    const selectedProjectInvite = document.querySelector('#selected-project-invite');
    const taskCount = document.querySelector('#task-count');
    const taskStatusFilter = document.querySelector('#task-status-filter');
    const taskMessage = document.querySelector('#task-message');
    const newTaskToggle = document.querySelector('#new-task-toggle');
    const taskFormPanel = document.querySelector('#task-form-panel');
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
    const activityCount = document.querySelector('#activity-count');
    const activityMessage = document.querySelector('#activity-message');
    const activityList = document.querySelector('#activity-list');
    const taskStatusLabels = {
        not_started: 'Not started',
        in_progress: 'In progress',
        completed: 'Completed',
    };
    const submissionStatusLabels = {
        submitted: 'Submitted',
        in_review: 'In review',
        revision_needed: 'Revision needed',
    };
    const acceptedSubmissionExtensions = [
        '.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.odt', '.ods', '.odp',
        '.jpg', '.jpeg', '.png', '.gif', '.webp', '.zip', '.txt', '.csv', '.md', '.json',
        '.sql', '.py', '.js', '.ts', '.java', '.c', '.h', '.cpp', '.hpp', '.css',
    ].join(',');
    let selectedProject = null;
    let projectTasks = [];
    let editingTaskId = null;
    let currentUser = null;

    const setTaskMessage = (message, isError = false) => {
        taskMessage.textContent = message;
        taskMessage.classList.toggle('is-error', isError);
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

    const closeTaskForm = () => {
        taskFormPanel.hidden = true;
        taskForm.reset();
        editingTaskId = null;
    };

    const openTaskForm = (task = null) => {
        if (!selectedProject) {
            return;
        }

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
        taskFormPanel.hidden = false;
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

    const uploadSubmission = async (task, fileInput, submitButton) => {
        const files = fileInput.files;

        if (!currentUser || files.length === 0) {
            setTaskMessage('Choose at least one file to submit.', true);
            return;
        }

        submitButton.disabled = true;
        setTaskMessage('');

        try {
            await submitTaskFiles(task.id, currentUser.id, files);
            fileInput.value = '';

            if (await loadTasks()) {
                setTaskMessage('Your submission was uploaded.');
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

    const setSubmissionReviewStatus = async (submission, statusControl) => {
        const previousStatus = submission.status;
        const nextStatus = statusControl.value;

        if (!nextStatus) {
            return;
        }

        statusControl.disabled = true;
        setTaskMessage('');

        try {
            const { error } = await reviewTaskSubmission(submission.id, nextStatus);

            if (error) {
                throw error;
            }

            if (await loadTasks()) {
                setTaskMessage('Submission review status updated.');
            }
            await loadActivity();
        } catch (error) {
            statusControl.value = previousStatus === 'submitted' ? '' : previousStatus;
            setTaskMessage(
                error instanceof Error ? error.message : 'We could not update the review status. Please try again.',
                true,
            );
        } finally {
            statusControl.disabled = false;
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

        if (canReviewSubmission(task, submission)) {
            const reviewStatus = document.createElement('select');
            reviewStatus.className = 'submission-review-select';
            reviewStatus.setAttribute('aria-label', `Review submission from ${getProfileName(submission.profiles)}`);

            const placeholder = document.createElement('option');
            placeholder.value = '';
            placeholder.textContent = 'Set review status';
            reviewStatus.append(placeholder);

            for (const statusValue of ['in_review', 'revision_needed']) {
                const option = document.createElement('option');
                option.value = statusValue;
                option.textContent = submissionStatusLabels[statusValue];
                reviewStatus.append(option);
            }

            reviewStatus.value = submission.status === 'submitted' ? '' : submission.status;
            reviewStatus.addEventListener('change', () => {
                void setSubmissionReviewStatus(submission, reviewStatus);
            });
            entry.append(reviewStatus);
        }

        return entry;
    };

    const createSubmissionPanel = (task) => {
        const submissions = [...(task.task_submissions ?? [])]
            .sort((first, second) => new Date(second.submitted_at) - new Date(first.submitted_at));
        const panel = document.createElement('details');
        panel.className = 'submission-panel';

        const summary = document.createElement('summary');
        summary.textContent = `Deliverables (${submissions.length} ${submissions.length === 1 ? 'submission' : 'submissions'})`;
        panel.append(summary);

        if (canSubmitTaskFiles(task)) {
            const form = document.createElement('form');
            form.className = 'submission-upload-form';

            const fileInput = document.createElement('input');
            fileInput.type = 'file';
            fileInput.multiple = true;
            fileInput.accept = acceptedSubmissionExtensions;
            fileInput.className = 'submission-file-input';
            fileInput.setAttribute('aria-label', `Choose deliverable files for ${task.title}`);

            const uploadButton = document.createElement('button');
            uploadButton.type = 'submit';
            uploadButton.className = 'submission-upload-button';
            uploadButton.textContent = 'Upload submission';

            const hint = document.createElement('small');
            hint.className = 'submission-upload-hint';
            hint.textContent = 'Up to 10 files, 25 MB each and 50 MB total. Previous submissions are kept.';

            form.addEventListener('submit', (event) => {
                event.preventDefault();
                void uploadSubmission(task, fileInput, uploadButton);
            });

            form.append(fileInput, uploadButton, hint);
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

    const createTaskCard = (task) => {
        const card = document.createElement('article');
        card.className = 'task-card';

        const header = document.createElement('div');
        header.className = 'task-card-header';

        const title = document.createElement('h4');
        title.className = 'task-card-title';
        title.textContent = task.title;

        let status;

        if (canUpdateTaskStatus(task)) {
            status = document.createElement('select');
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
        } else {
            status = document.createElement('span');
            status.className = `task-status task-status-${task.status}`;
            status.textContent = taskStatusLabels[task.status] ?? task.status;
        }

        header.append(title, status);

        if (canManageTask(task)) {
            const actions = document.createElement('div');
            actions.className = 'task-card-actions';

            const editButton = document.createElement('button');
            editButton.type = 'button';
            editButton.textContent = 'Edit';
            editButton.addEventListener('click', () => openTaskForm(task));

            const deleteButton = document.createElement('button');
            deleteButton.type = 'button';
            deleteButton.className = 'delete-task-button';
            deleteButton.textContent = 'Delete';
            if ((task.task_submissions ?? []).length > 0) {
                deleteButton.disabled = true;
                deleteButton.title = 'Tasks with submission history cannot be deleted.';
            }
            deleteButton.addEventListener('click', () => {
                void deleteTask(task, deleteButton);
            });

            actions.append(editButton, deleteButton);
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

        card.append(createSubmissionPanel(task));

        return card;
    };

    const renderTasks = () => {
        const filter = taskStatusFilter.value;
        const visibleTasks = filter === 'all'
            ? projectTasks
            : projectTasks.filter((task) => task.status === filter);

        taskCount.textContent = `${projectTasks.length} ${projectTasks.length === 1 ? 'task' : 'tasks'}`;
        emptyTasks.hidden = visibleTasks.length > 0;
        tasksList.replaceChildren(...visibleTasks.map(createTaskCard));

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

            return `${actorName} submitted ${fileCount} ${fileCount === 1 ? 'file' : 'files'} for “${activity.task_title}”.`;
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
        selectedProjectTitle.textContent = project.name;
        selectedProjectSubtitle.textContent = [
            project.course_code || 'Group project',
            formatDeadline(project.final_deadline),
        ].join(' · ');
        selectedProjectInvite.textContent = project.invite_code;
        taskStatusFilter.value = 'all';
        closeTaskForm();
        populateAssigneeOptions(project);
        await Promise.all([loadTasks(), loadActivity()]);
    };

    const closeProject = () => {
        closeTaskForm();
        projectDetailPanel.hidden = true;
        projectOverview.hidden = false;
        selectedProject = null;
        projectTasks = [];
        tasksList.replaceChildren();
        taskCount.textContent = '';
        emptyTasks.hidden = true;
        activityList.replaceChildren();
        activityCount.textContent = '';
        activityMessage.textContent = 'No activity yet.';
        setTaskMessage('');
    };

    const deleteTask = async (task, button) => {
        if (!window.confirm(`Delete "${task.title}"? This cannot be undone.`)) {
            return;
        }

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

    newTaskToggle.addEventListener('click', () => {
        if (taskFormPanel.hidden) {
            openTaskForm();
        } else {
            closeTaskForm();
        }
    });

    cancelTaskForm.addEventListener('click', closeTaskForm);
    taskStatusFilter.addEventListener('change', renderTasks);

    taskForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const title = taskTitleInput.value.trim();

        if (!selectedProject || !title) {
            setTaskMessage('Enter a task title before saving.', true);
            return;
        }

        const taskId = editingTaskId;
        const successMessage = taskId ? 'Task updated.' : 'Task created.';
        saveTaskButton.disabled = true;
        saveTaskLabel.textContent = 'Saving...';
        setTaskMessage('');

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
            setTaskMessage(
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
        closeProject,
    };
};
