import {
    createProject,
    deleteProject,
    fetchProjects,
    joinProject,
} from '../services/projectService';
import { getWorkspaceVersion } from '../services/apiClient';
import { showActionError, showToast } from './toastNotifications';
import { followWorkspaceLink, workspacePath } from '../utils/workspaceRoutes';

export const initializeProjectWorkspace = ({ onOpenProject, onProjectsLoaded, onNavigateProject }) => {
    const dashboardMessage = document.querySelector('#dashboard-message');
    const createProjectToggle = document.querySelector('#create-project-toggle');
    const joinProjectToggle = document.querySelector('#join-project-toggle');
    const createProjectDialog = document.querySelector('#create-project-dialog');
    const joinProjectDialog = document.querySelector('#join-project-dialog');
    const createProjectMessage = document.querySelector('#create-project-message');
    const joinProjectMessage = document.querySelector('#join-project-message');
    const projectDeleteDialog = document.querySelector('#project-delete-dialog');
    const projectDeleteName = document.querySelector('#project-delete-name');
    const projectDeleteConfirmation = document.querySelector('#project-delete-confirmation');
    const projectDeleteMessage = document.querySelector('#project-delete-message');
    const confirmProjectDeleteButton = document.querySelector('#confirm-project-delete');
    const cancelProjectDeleteButton = document.querySelector('#cancel-project-delete');
    const closeProjectDeleteButton = document.querySelector('#close-project-delete');
    const createProjectForm = document.querySelector('#create-project-form');
    const joinProjectForm = document.querySelector('#join-project-form');
    const createProjectSubmit = document.querySelector('#create-project-submit');
    const joinProjectSubmit = document.querySelector('#join-project-submit');
    const projectNameInput = document.querySelector('#project-name');
    const courseCodeInput = document.querySelector('#course-code');
    const finalDeadlineInput = document.querySelector('#final-deadline');
    const inviteCodeInput = document.querySelector('#invite-code');
    const projectCount = document.querySelector('#project-count');
    const emptyProjects = document.querySelector('#empty-projects');
    const projectsList = document.querySelector('#projects-list');
    let currentUser = null;
    let pendingProjectDeletion = null;
    let onProjectDeleted = null;
    let loadedProjects = [];
    let projectLoadSequence = 0;

    const setDashboardMessage = (message, isError = false) => {
        dashboardMessage.textContent = message;
        dashboardMessage.classList.toggle('is-error', isError);
    };

    const setProjectFormMessage = (messageElement, message, isError = false) => {
        messageElement.textContent = message;
        messageElement.classList.toggle('is-error', isError);
    };

    const requestProjectDeletion = (project, onDeleted = null) => {
        pendingProjectDeletion = project;
        onProjectDeleted = onDeleted;
        projectDeleteName.textContent = project.name;
        projectDeleteConfirmation.value = '';
        projectDeleteMessage.textContent = '';
        projectDeleteMessage.classList.remove('is-error');
        confirmProjectDeleteButton.disabled = true;
        projectDeleteDialog.showModal();
        projectDeleteConfirmation.focus();
    };

    const closeProjectPanels = () => {
        if (createProjectDialog.open) {
            createProjectDialog.close();
        }

        if (joinProjectDialog.open) {
            joinProjectDialog.close();
        }
    };

    const createProjectActionsMenu = (project) => {
        const menu = document.createElement('details');
        menu.className = 'project-actions-menu';
        menu.dataset.projectActionsMenu = '';

        const trigger = document.createElement('summary');
        trigger.setAttribute('aria-label', `Actions for ${project.name}`);
        trigger.title = `Actions for ${project.name}`;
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

        const deleteButton = document.createElement('button');
        deleteButton.type = 'button';
        deleteButton.className = 'delete-task-button';
        deleteButton.textContent = 'Delete project';
        deleteButton.addEventListener('click', () => {
            menu.open = false;
            requestProjectDeletion(project);
        });

        const menuItems = document.createElement('div');
        menuItems.className = 'project-actions-menu-items';
        menuItems.append(deleteButton);
        menu.append(trigger, menuItems);
        return menu;
    };

    const createProjectCard = (project) => {
        const card = document.createElement('article');
        card.className = 'project-card';

        const memberships = project.project_members ?? [];
        const tasks = project.tasks ?? [];
        const completedTasks = tasks.filter((task) => task.status === 'completed').length;
        const progress = tasks.length === 0 ? 0 : Math.round((completedTasks / tasks.length) * 100);
        const course = project.course_code || 'Group project';
        const deadline = getDeadlineSummary(project.final_deadline);

        const openButton = document.createElement('a');
        openButton.href = workspacePath({ projectId: project.id });
        openButton.className = 'project-card-open';
        openButton.setAttribute('aria-label', `Open ${project.name}`);

        const courseBadge = document.createElement('span');
        courseBadge.className = 'project-card-course';
        courseBadge.textContent = course;

        const title = document.createElement('span');
        title.className = 'project-card-title';
        title.textContent = project.name;

        const progressTrack = document.createElement('span');
        progressTrack.className = 'project-progress-track';
        progressTrack.setAttribute('role', 'progressbar');
        progressTrack.setAttribute('aria-label', `${project.name} tasks completed`);
        progressTrack.setAttribute('aria-valuemin', '0');
        progressTrack.setAttribute('aria-valuemax', '100');
        progressTrack.setAttribute('aria-valuenow', String(progress));

        const progressValue = document.createElement('span');
        progressValue.className = 'project-progress-value';
        progressValue.style.width = `${progress}%`;
        progressTrack.append(progressValue);

        const stats = document.createElement('span');
        stats.className = 'project-card-stats';

        const taskSummary = document.createElement('span');
        taskSummary.textContent = `${completedTasks} of ${tasks.length} tasks done`;

        const deadlineSummary = document.createElement('span');
        deadlineSummary.textContent = deadline;
        stats.append(taskSummary, deadlineSummary);

        const memberSummary = document.createElement('span');
        memberSummary.className = 'project-card-members';
        memberSummary.textContent = `${memberships.length} ${memberships.length === 1 ? 'member' : 'members'}`;

        openButton.append(courseBadge, title, progressTrack, stats, memberSummary);
        openButton.addEventListener('click', (event) => followWorkspaceLink(event, () => onNavigateProject
            ? onNavigateProject(project) : onOpenProject(project)));

        card.append(openButton);

        if (memberships.some((membership) => {
            return membership.user_id === currentUser?.id && membership.role === 'leader';
        })) {
            card.append(createProjectActionsMenu(project));
        }

        return card;
    };

    const getDeadlineSummary = (deadline) => {
        if (!deadline) {
            return 'No deadline';
        }

        const [year, month, day] = deadline.split('-').map(Number);
        const deadlineDate = new Date(year, month - 1, day);
        const today = new Date();
        today.setHours(0, 0, 0, 0);
        const daysRemaining = Math.round((deadlineDate - today) / 86400000);

        if (daysRemaining < 0) {
            return `${Math.abs(daysRemaining)} ${Math.abs(daysRemaining) === 1 ? 'day' : 'days'} overdue`;
        }

        if (daysRemaining === 0) {
            return 'Due today';
        }

        return `${daysRemaining} ${daysRemaining === 1 ? 'day' : 'days'} left`;
    };

    const renderProjects = (projects) => {
        loadedProjects = projects;
        projectCount.textContent = `${projects.length} ${projects.length === 1 ? 'project' : 'projects'}`;
        emptyProjects.hidden = projects.length > 0;
        projectsList.replaceChildren(...projects.map(createProjectCard));
        onProjectsLoaded?.(projects);
    };

    const loadProjects = async () => {
        const sequence = ++projectLoadSequence;
        const userId = currentUser?.id;

        if (!userId) {
            return false;
        }

        setDashboardMessage('');

        try {
            while (sequence === projectLoadSequence && currentUser?.id === userId) {
                const version = getWorkspaceVersion();
                const projects = await fetchProjects();

                if (sequence !== projectLoadSequence || currentUser?.id !== userId) {
                    return false;
                }

                if (version !== getWorkspaceVersion()) {
                    continue;
                }

                renderProjects(projects);
                return true;
            }
            return false;
        } catch (error) {
            if (sequence !== projectLoadSequence || currentUser?.id !== userId) {
                return false;
            }

            setDashboardMessage(
                error instanceof Error ? error.message : 'We could not load your projects. Please try again.',
                true,
            );

            return false;
        }
    };

    const submitProjectForm = async (
        projectForm,
        submitButton,
        submitText,
        messageElement,
        action,
        successMessage,
    ) => {
        const buttonLabel = submitButton.querySelector('span');
        submitButton.disabled = true;
        buttonLabel.textContent = 'Please wait...';
        setProjectFormMessage(messageElement, '');

        try {
            const { error } = await action();

            if (error) {
                throw error;
            }

            projectForm.reset();
            closeProjectPanels();
            showToast(successMessage);
            await loadProjects();
        } catch (error) {
            setProjectFormMessage(
                messageElement,
                error instanceof Error ? error.message : 'We could not complete that request. Please try again.',
                true,
            );
            showActionError(error, 'We could not complete that request. Please try again.');
        } finally {
            submitButton.disabled = false;
            buttonLabel.textContent = submitText;
        }
    };

    const closeProjectDeleteDialog = () => {
        pendingProjectDeletion = null;
        onProjectDeleted = null;
        projectDeleteConfirmation.value = '';
        confirmProjectDeleteButton.disabled = true;

        if (projectDeleteDialog.open) {
            projectDeleteDialog.close();
        }
    };

    const confirmProjectDeletion = async () => {
        if (!pendingProjectDeletion
            || projectDeleteConfirmation.value !== pendingProjectDeletion.name) {
            return;
        }

        const project = pendingProjectDeletion;
        const handleProjectDeleted = onProjectDeleted;
        confirmProjectDeleteButton.disabled = true;
        confirmProjectDeleteButton.textContent = 'Deleting...';
        projectDeleteMessage.textContent = '';
        projectDeleteMessage.classList.remove('is-error');

        try {
            await deleteProject(project.id);
            closeProjectDeleteDialog();
            handleProjectDeleted?.();
            showToast('Project deleted.');
            await loadProjects();
        } catch (error) {
            projectDeleteMessage.textContent = error instanceof Error
                ? error.message
                : 'We could not delete this project. Please try again.';
            projectDeleteMessage.classList.add('is-error');
            showActionError(error, 'We could not delete this project. Please try again.');
        } finally {
            confirmProjectDeleteButton.textContent = 'Delete project';
            confirmProjectDeleteButton.disabled = projectDeleteConfirmation.value
                !== pendingProjectDeletion?.name;
        }
    };

    createProjectToggle.addEventListener('click', () => {
        closeProjectPanels();
        setProjectFormMessage(createProjectMessage, '');
        createProjectDialog.showModal();
        projectNameInput.focus();
    });

    joinProjectToggle.addEventListener('click', () => {
        closeProjectPanels();
        setProjectFormMessage(joinProjectMessage, '');
        joinProjectDialog.showModal();
        inviteCodeInput.focus();
    });

    document.querySelector('#cancel-create-project').addEventListener('click', () => {
        createProjectDialog.close();
    });
    document.querySelector('#cancel-join-project').addEventListener('click', () => {
        joinProjectDialog.close();
    });

    for (const dialog of [createProjectDialog, joinProjectDialog]) {
        dialog.addEventListener('click', (event) => {
            if (event.target === dialog) {
                dialog.close();
            }
        });
    }

    projectDeleteConfirmation.addEventListener('input', () => {
        confirmProjectDeleteButton.disabled = projectDeleteConfirmation.value
            !== pendingProjectDeletion?.name;
    });
    confirmProjectDeleteButton.addEventListener('click', () => {
        void confirmProjectDeletion();
    });
    cancelProjectDeleteButton.addEventListener('click', closeProjectDeleteDialog);
    closeProjectDeleteButton.addEventListener('click', closeProjectDeleteDialog);
    projectDeleteDialog.addEventListener('click', (event) => {
        if (event.target === projectDeleteDialog) {
            closeProjectDeleteDialog();
        }
    });
    projectDeleteDialog.addEventListener('close', () => {
        pendingProjectDeletion = null;
        onProjectDeleted = null;
        projectDeleteConfirmation.value = '';
        confirmProjectDeleteButton.disabled = true;
    });
    document.addEventListener('click', (event) => {
        document.querySelectorAll('[data-project-actions-menu][open]').forEach((menu) => {
            if (!menu.contains(event.target)) {
                menu.open = false;
            }
        });
    });

    createProjectForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const name = projectNameInput.value.trim();

        if (!name || !currentUser) {
            setProjectFormMessage(
                createProjectMessage,
                'Enter a project title and sign in to create a project.',
                true,
            );
            return;
        }

        await submitProjectForm(
            createProjectForm,
            createProjectSubmit,
            'Create project',
            createProjectMessage,
            () => createProject({
                name,
                course_code: courseCodeInput.value.trim() || null,
                final_deadline: finalDeadlineInput.value || null,
            }),
            'Project created. Share its invite code with your team.',
        );
    });

    joinProjectForm.addEventListener('submit', async (event) => {
        event.preventDefault();
        const inviteCode = inviteCodeInput.value
            .trim()
            .toUpperCase()
            .replace(/^CRAFT-/, '')
            .replace(/-/g, '');

        if (!/^[A-F0-9]{16}$/.test(inviteCode)) {
            setProjectFormMessage(joinProjectMessage, 'Enter a valid CRAFT invite code.', true);
            return;
        }

        await submitProjectForm(
            joinProjectForm,
            joinProjectSubmit,
            'Join project',
            joinProjectMessage,
            () => joinProject(inviteCode),
            'You joined the project.',
        );
    });

    return {
        setUser(user) {
            projectLoadSequence += 1;
 
 
            currentUser = user;
        },
        setProjects(projects) {
            projectLoadSequence += 1;

            if (currentUser) {
                setDashboardMessage('');
                renderProjects(projects);
            }
        },
        async openProjectById(projectId) {
            const project = loadedProjects.find((loadedProject) => loadedProject.id === projectId);

            if (!project) {
                return false;
            }

            await onOpenProject(project);
            return true;
        },
        loadProjects,
        requestProjectDeletion,
        clear() {
            projectLoadSequence += 1;
            currentUser = null;
            loadedProjects = [];
            closeProjectPanels();
            closeProjectDeleteDialog();
            projectCount.textContent = '';
            projectsList.replaceChildren();
            emptyProjects.hidden = true;
            setDashboardMessage('');
        },
    };
};
