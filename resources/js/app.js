import { initializeAuthentication } from './features/authentication';
import { initializeProjectWorkspace } from './features/projectWorkspace';
import { initializeTaskWorkspace } from './features/taskWorkspace';
import { initializeWorkspaceNavigation } from './features/workspaceNavigation';

if (document.querySelector('#google-auth-button')) {
    let projects;
    const tasks = initializeTaskWorkspace({
        onRequestProjectDeletion: (project, onDeleted) => {
            projects.requestProjectDeletion(project, onDeleted);
        },
        onProjectsChanged: () => projects.loadProjects(),
    });
    projects = initializeProjectWorkspace({
        onOpenProject: tasks.openProject,
    });
    const navigation = initializeWorkspaceNavigation({
        onCloseProject: tasks.closeProject,
        onOpenTask: async (projectId, taskId) => {
            const openedProject = await projects.openProjectById(projectId);
            return openedProject && tasks.openTask(taskId);
        },
    });

    initializeAuthentication({
        onAuthenticated: (user, initialProjects) => {
            tasks.setUser(user);
            projects.setUser(user);
            navigation.setUser(user);
            projects.setProjects(initialProjects);
        },
        onSignedOut: () => {
            navigation.clear();
            projects.clear();
            tasks.setUser(null);
            tasks.closeProject();
        },
    });
}
