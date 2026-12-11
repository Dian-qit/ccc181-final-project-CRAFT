import { initializeAuthentication } from './features/authentication';
import { initializeProjectWorkspace } from './features/projectWorkspace';
import { initializeTaskWorkspace } from './features/taskWorkspace';
import { initializeWorkspaceNavigation } from './features/workspaceNavigation';
import { createWorkspaceRealtime } from './features/workspaceRealtime';
import { initializeAccountOptions } from './features/accountOptions';
import { initializeTheme } from './features/theme';
import { clearToasts, initializeToastNotifications } from './features/toastNotifications';

initializeTheme();
initializeToastNotifications();

if (document.querySelector('#google-auth-button')) {
    let projects;
    let realtime;
    const tasks = initializeTaskWorkspace({
        onRequestProjectDeletion: (project, onDeleted) => {
            projects.requestProjectDeletion(project, onDeleted);
        },
        onProjectsChanged: () => projects.loadProjects(),
        onTaskSaved: () => Promise.all([navigation.refresh(), projects.loadProjects()]),
    });
    projects = initializeProjectWorkspace({
        onOpenProject: tasks.openProject,
        onProjectsLoaded: (loadedProjects) => {
            tasks.reconcileProjects(loadedProjects);
            realtime?.setProjects(loadedProjects);
        },
    });
    const navigation = initializeWorkspaceNavigation({
        onCloseProject: tasks.closeProject,
        onCreateTask: (dueDate) => tasks.openCalendarTaskForm(dueDate),
        onOpenTask: async (projectId, taskId) => {
            const openedProject = await projects.openProjectById(projectId);
            return openedProject && tasks.openTask(taskId);
        },
    });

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
            await realtime.setUser(user, initialProjects);
        },
        onSignedOut: () => {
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
