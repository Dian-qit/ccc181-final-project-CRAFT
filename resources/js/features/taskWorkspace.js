import { getWorkspaceElements } from './tasks/workspaceElements';
import { createTaskPermissions } from './tasks/taskPermissions';
import { createProjectManagement } from './tasks/projectManagement';
import { createTaskForm } from './tasks/taskForm';
import { createTaskActions } from './tasks/taskActions';
import { createSubmissionPanelActions } from './tasks/submissionPanel';
import { createTaskRendering } from './tasks/taskRendering';
import { createProjectActivity } from './tasks/projectActivity';
import { bindTaskEvents } from './tasks/taskEvents';
import { bindProjectManagementEvents } from './tasks/projectManagementEvents';
import { fetchProjectTasks } from '../services/taskService';
import { formatDeadline, formatInviteCode } from '../utils/format';
import { createProjectDataCache } from '../utils/projectDataCache';

export const initializeTaskWorkspace = ({
    onRequestProjectDeletion, onProjectsChanged, onTaskSaved,
    onNavigateProjects, onProjectClosed, onTaskOpened, onTaskClosed,
} = {}) => {
    const elements = getWorkspaceElements();
    const projectDataCache = createProjectDataCache();
    const state = {
        selectedProject: null,
        availableProjects: [],
        taskFormProject: null,
        taskFormProjects: [],
        projectTasks: [],
        editingTaskId: null,
        activeTaskDetailsId: null,
        pendingTaskDeletion: null,
        pendingMemberRemoval: null,
        currentUser: null,
        taskViewMode: 'board',
        taskLoadSequence: 0,
        activityLoadSequence: 0,
    };
    const actions = {};
    const context = {
        elements, state, actions, projectDataCache,
        callbacks: { onRequestProjectDeletion, onProjectsChanged, onTaskSaved, onNavigateProjects, onProjectClosed, onTaskOpened, onTaskClosed },
    };

    const setTaskMessage = (message, isError = false) => {
        elements.taskMessage.textContent = message;
        elements.taskMessage.classList.toggle('is-error', isError);
        elements.taskDetailsMessage.textContent = message;
        elements.taskDetailsMessage.classList.toggle('is-error', isError);

        if (!elements.projectManageView.hidden) {
            elements.manageMessage.textContent = message;
            elements.manageMessage.classList.toggle('is-error', isError);
        }
    };

    const loadTasks = async ({ preserveDrafts = false } = {}) => {
        if (!state.selectedProject) {
            return false;
        }

        const projectId = state.selectedProject.id;
        const sequence = ++state.taskLoadSequence;
        const cachedTasks = projectDataCache.get(projectId, 'tasks');
        const isFresh = projectDataCache.isFresh(projectId, 'tasks');
        actions.setTaskMessage(cachedTasks === undefined ? 'Loading tasks...' : !isFresh ? 'Updating tasks...' : '');

        if (isFresh && state.projectTasks === cachedTasks) {
            return true;
        }

        if (cachedTasks === undefined) {
            elements.emptyTasks.hidden = true;
        }

        try {
            const tasks = await projectDataCache.load(projectId, 'tasks', () => fetchProjectTasks(projectId));

            if (sequence !== state.taskLoadSequence || state.selectedProject?.id !== projectId) {
                return false;
            }

            state.projectTasks = tasks;
            actions.renderTasks({ preserveDrafts });
            actions.setTaskMessage('');
            return true;
        } catch (error) {
            if (sequence === state.taskLoadSequence && state.selectedProject?.id === projectId) {
                actions.setTaskMessage(error instanceof Error ? error.message : 'We could not load tasks. Please try again.', true);
            }

            return false;
        }
    };

    const openProject = async (project) => {
        actions.closeTaskDetails({ notify: false });
        state.activityLoadSequence += 1;
        state.selectedProject = project;
        state.projectTasks = projectDataCache.get(project.id, 'tasks') ?? [];
        actions.renderTasks();
        elements.projectOverview.hidden = true;
        elements.projectDetailPanel.hidden = false;
        elements.projectManageTab.hidden = !actions.isProjectLeader();
        elements.projectOverviewTab.hidden = actions.isProjectLeader();
        elements.selectedProjectTitle.textContent = project.name;
        elements.selectedProjectSubtitle.textContent = [
            project.course_code || 'Group project',
            formatDeadline(project.final_deadline),
        ].join(' · ');
        elements.selectedProjectInvite.textContent = formatInviteCode(project.invite_code);
        actions.renderManageProject();
        actions.setManageMessage('');
        elements.taskStatusFilter.value = 'all';
        actions.setProjectSection('tasks', false);
        actions.closeTaskForm();
        actions.populateAssigneeOptions(project);
        actions.restoreActivity();
        await actions.loadTasks();
    };

    const closeProject = ({ notify = true } = {}) => {
        const projectId = state.selectedProject?.id;
        state.taskLoadSequence += 1;
        state.activityLoadSequence += 1;
        actions.closeTaskDetails({ notify: false });
        actions.closeTaskForm();
        actions.closeProjectEditDialog();
        actions.closeMemberRemoveDialog();
        state.pendingTaskDeletion = null;
        if (elements.taskDeleteDialog.open) {
            elements.taskDeleteDialog.close();
        }
        elements.projectDetailPanel.hidden = true;
        elements.projectOverview.hidden = false;
        elements.projectManageTab.hidden = true;
        elements.projectOverviewTab.hidden = true;
        state.selectedProject = null;
        state.projectTasks = [];
        elements.taskBoard.replaceChildren();
        elements.taskBoard.hidden = true;
        elements.tasksTableBody.replaceChildren();
        elements.manageTasksTableBody.replaceChildren();
        elements.manageMembersList.replaceChildren();
        elements.overviewMembersList.replaceChildren();
        elements.tasksList.hidden = true;
        elements.taskCount.textContent = '';
        elements.emptyTasks.hidden = true;
        elements.activityList.replaceChildren();
        elements.activityCount.textContent = '';
        elements.activityMessage.textContent = 'No activity yet.';
        actions.setManageMessage('');
        actions.setTaskMessage('');
        actions.setProjectSection('tasks');
        if (notify && projectId) { onProjectClosed?.(projectId); }
    };

    const setProjectSection = (section, refresh = true) => {
        const activeSection = section === 'activity'
            ? 'activity'
            : section === 'manage' && actions.isProjectLeader()
                ? 'manage'
                : section === 'overview' && state.selectedProject && !actions.isProjectLeader()
                    ? 'overview'
                    : 'tasks';
        const showTasks = activeSection === 'tasks';
        const showActivity = activeSection === 'activity';
        const showManage = activeSection === 'manage';
        const showOverview = activeSection === 'overview';
        elements.projectTasksView.hidden = !showTasks;
        elements.projectActivityView.hidden = !showActivity;
        elements.projectManageView.hidden = !showManage;
        elements.projectOverviewView.hidden = !showOverview;
        elements.projectTasksTab.classList.toggle('is-active', showTasks);
        elements.projectActivityTab.classList.toggle('is-active', showActivity);
        elements.projectManageTab.classList.toggle('is-active', showManage);
        elements.projectOverviewTab.classList.toggle('is-active', showOverview);
        elements.projectTasksTab.setAttribute('aria-selected', String(showTasks));
        elements.projectActivityTab.setAttribute('aria-selected', String(showActivity));
        elements.projectManageTab.setAttribute('aria-selected', String(showManage));
        elements.projectOverviewTab.setAttribute('aria-selected', String(showOverview));

        if (!refresh) {
            return;
        }

        if (showActivity) {
            return actions.loadActivity();
        }

        if (showOverview) {
            return;
        }

        if (state.selectedProject) {
            return actions.loadTasks();
        }
    };

    const setTaskViewMode = (mode) => {
        state.taskViewMode = mode;
        elements.taskViewBoardButton.classList.toggle('is-active', mode === 'board');
        elements.taskViewListButton.classList.toggle('is-active', mode === 'list');
        elements.taskViewBoardButton.setAttribute('aria-pressed', String(mode === 'board'));
        elements.taskViewListButton.setAttribute('aria-pressed', String(mode === 'list'));
        actions.renderTasks();
    };

    const copyInviteCode = async () => {
        elements.inviteCopyMessage.textContent = '';
        elements.inviteCopyMessage.classList.remove('is-error');

        if (!navigator.clipboard?.writeText) {
            elements.inviteCopyMessage.textContent = 'Clipboard access is unavailable. Select and copy the code instead.';
            elements.inviteCopyMessage.classList.add('is-error');
            return;
        }

        elements.copyInviteCodeButton.disabled = true;

        try {
            await navigator.clipboard.writeText(elements.selectedProjectInvite.textContent);
            elements.inviteCopyMessage.textContent = 'Invite code copied.';
        } catch (error) {
            elements.inviteCopyMessage.textContent = error instanceof Error
                ? `Could not copy the invite code: ${error.message}`
                : 'Could not copy the invite code. Select and copy it instead.';
            elements.inviteCopyMessage.classList.add('is-error');
        } finally {
            elements.copyInviteCodeButton.disabled = false;
        }
    };

    Object.assign(actions, {
        setTaskMessage,
        loadTasks,
        openProject,
        closeProject,
        setProjectSection,
        setTaskViewMode,
        copyInviteCode,
    });
    Object.assign(actions, createTaskPermissions(context));
    Object.assign(actions, createProjectManagement(context));
    Object.assign(actions, createTaskForm(context));
    Object.assign(actions, createTaskActions(context));
    Object.assign(actions, createSubmissionPanelActions(context));
    Object.assign(actions, createTaskRendering(context));
    Object.assign(actions, createProjectActivity(context));
    bindTaskEvents(context);
    bindProjectManagementEvents(context);
    elements.openInviteDialogButton.addEventListener('click', () => {
        elements.inviteCopyMessage.textContent = '';
        elements.inviteCopyMessage.classList.remove('is-error');
        elements.inviteDialog.showModal();
    });
    elements.copyInviteCodeButton.addEventListener('click', () => {
        void actions.copyInviteCode();
    });
    elements.closeInviteDialogButton.addEventListener('click', () => elements.inviteDialog.close());
    elements.projectTasksTab.addEventListener('click', () => actions.setProjectSection('tasks'));
    elements.projectActivityTab.addEventListener('click', () => actions.setProjectSection('activity'));
    elements.projectManageTab.addEventListener('click', () => actions.setProjectSection('manage'));
    elements.projectOverviewTab.addEventListener('click', () => actions.setProjectSection('overview'));
    elements.taskViewBoardButton.addEventListener('click', () => actions.setTaskViewMode('board'));
    elements.taskViewListButton.addEventListener('click', () => actions.setTaskViewMode('list'));

    window.addEventListener('focus', () => {
        if (state.selectedProject && !elements.projectDetailPanel.hidden) {
            const section = !elements.projectActivityView.hidden
                ? 'activity'
                : !elements.projectManageView.hidden ? 'manage'
                    : !elements.projectOverviewView.hidden ? 'overview' : 'tasks';
            void actions.setProjectSection(section);
        }
    });

    return {
        setUser(user) {
            if (state.currentUser?.id !== user?.id) {
                state.availableProjects = [];
                projectDataCache.clear();
                actions.closeProject();
            }

            state.taskLoadSequence += 1;
            state.activityLoadSequence += 1;
            state.currentUser = user;
        },
        openProject: actions.openProject,
        openCalendarTaskForm(dueDate) {
            if (state.currentUser) {
                actions.openTaskForm(null, { projects: state.availableProjects, dueDate });
            }
        },
        reconcileProjects(projects) {
            state.availableProjects = projects;
            if (!elements.taskProjectField.hidden && state.taskFormProject
                && !projects.some((project) => project.id === state.taskFormProject.id)) {
                actions.closeTaskForm();
            }

            if (!state.selectedProject) {
                return;
            }

            const project = projects.find(({ id }) => id === state.selectedProject.id);
            if (!project) {
                projectDataCache.clear();
                actions.closeProject();
                return;
            }

            state.selectedProject = project;
            elements.selectedProjectTitle.textContent = project.name;
            elements.selectedProjectSubtitle.textContent = [
                project.course_code || 'Group project', formatDeadline(project.final_deadline),
            ].join(' · ');
            elements.selectedProjectInvite.textContent = formatInviteCode(project.invite_code);
            elements.projectManageTab.hidden = !actions.isProjectLeader();
            elements.projectOverviewTab.hidden = actions.isProjectLeader();
            if (!actions.isProjectLeader()) {
                actions.closeProjectEditDialog();
                actions.closeMemberRemoveDialog();
                if (!elements.projectManageView.hidden) {
                    actions.setProjectSection('overview', false);
                }
            } else if (!elements.projectOverviewView.hidden) {
                actions.setProjectSection('manage', false);
            }
            actions.renderManageProject();
            actions.renderTasks({ preserveDrafts: true });
            if (!elements.taskFormDialog.open) {
                actions.populateAssigneeOptions(project);
            }
        },
        async refresh() {
            if (!state.selectedProject) {
                return true;
            }

            const refreshes = [actions.loadTasks({ preserveDrafts: true })];
            if (state.selectedProject && !elements.projectActivityView.hidden) {
                refreshes.push(actions.loadActivity());
            }
            return !(await Promise.all(refreshes)).includes(false);
        },
        openTask(taskId, options) {
            const task = state.projectTasks.find((projectTask) => projectTask.id === taskId);

            if (!task) {
                return false;
            }

            actions.openTaskDetails(task, options);
            return true;
        },
        closeProject: actions.closeProject,
    };
};
