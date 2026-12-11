import { initializeAuthentication } from './features/authentication';
import { initializeProjectWorkspace } from './features/projectWorkspace';
import { initializeTaskWorkspace } from './features/taskWorkspace';
import { initializeWorkspaceNavigation } from './features/workspaceNavigation';
import { createWorkspaceRealtime } from './features/workspaceRealtime';
import { initializeAccountOptions } from './features/accountOptions';
import { initializeTheme } from './features/theme';
import { clearToasts, initializeToastNotifications } from './features/toastNotifications';
import { createWorkspaceRouting } from './features/workspaceRouting';

initializeTheme();
initializeToastNotifications();

if (document.querySelector('#google-auth-button')) {
    let projects;
    let realtime;
    let routing;
    const tasks = initializeTaskWorkspace({
        onRequestProjectDeletion: (project, onDeleted) => {
            projects.requestProjectDeletion(project, onDeleted);
        },
        onProjectsChanged: () => projects.loadProjects(),
        onTaskSaved: () => Promise.all([navigation.refresh(), projects.loadProjects()]),
        onNavigateProjects: () => routing.navigate({ view: 'projects' }),
        onProjectClosed: (projectId) => routing?.projectClosed(projectId),
        onTaskOpened: (projectId, taskId) => routing?.taskOpened(projectId, taskId),
        onTaskClosed: (projectId) => routing?.taskClosed(projectId),
    });
    projects = initializeProjectWorkspace({
        onOpenProject: tasks.openProject,
        onNavigateProject: (project) => routing.navigate({ view: 'projects', projectId: project.id }),
        onProjectsLoaded: (loadedProjects) => {
            tasks.reconcileProjects(loadedProjects);
            realtime?.setProjects(loadedProjects);
        },
    });
    const navigation = initializeWorkspaceNavigation({
        onCloseProject: () => tasks.closeProject({ notify: false }),
        onNavigateView: (view) => routing.navigate({ view }),
        onNavigateTask: (projectId, taskId) => routing.navigate({ view: 'projects', projectId, taskId }),
        onCreateTask: (dueDate) => tasks.openCalendarTaskForm(dueDate),
        onOpenTask: async (projectId, taskId) => {
            const openedProject = await projects.openProjectById(projectId);
            return openedProject && tasks.openTask(taskId);
        },
    });

    routing = createWorkspaceRouting({ navigation, projects, tasks });

    realtime = createWorkspaceRealtime({
        onRefresh: async () => {
            const refreshed = await Promise.all([
                tasks.refresh(), navigation.refresh(), projects.loadProjects(),
            ]);
            if (refreshed.includes(false)) {
                throw new Error('Could not refresh workspace data.');
            }
        },
    });

    const accounts = initializeAccountOptions({
        onProfileChanged: () => Promise.all([tasks.refresh(), navigation.refresh(), projects.loadProjects()]),
    });

    initializeAuthentication({
        onAuthenticated: async (user, initialProjects, account) => {
            accounts.setAccount(user, account);
            tasks.setUser(user);
            projects.setUser(user);
            navigation.setUser(user);
            projects.setProjects(initialProjects);
            await Promise.all([routing.start(), realtime.setUser(user, initialProjects)]);
        },
        onSignedOut: () => {
            routing.clear();
            clearToasts();
            realtime.clear();
            accounts.clear();
            navigation.clear();
            projects.clear();
            tasks.setUser(null);
            tasks.closeProject();
        },
    });
}
