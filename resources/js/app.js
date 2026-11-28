import { initializeAuthentication } from './features/authentication';
import { initializeProjectWorkspace } from './features/projectWorkspace';
import { initializeTaskWorkspace } from './features/taskWorkspace';

if (document.querySelector('#auth-form')) {
    const tasks = initializeTaskWorkspace();
    const projects = initializeProjectWorkspace({
        onOpenProject: tasks.openProject,
    });

    initializeAuthentication({
        onAuthenticated: async (user) => {
            tasks.setUser(user);
            projects.setUser(user);
            await projects.loadProjects();
        },
        onSignedOut: () => {
            projects.clear();
            tasks.setUser(null);
            tasks.closeProject();
        },
    });
}
