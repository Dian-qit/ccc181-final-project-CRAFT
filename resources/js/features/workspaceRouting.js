import { parseWorkspacePath, takeWorkspaceDestination, workspacePath } from '../utils/workspaceRoutes';
import { showToast } from './toastNotifications';

export const createWorkspaceRouting = ({ navigation, projects, tasks }) => {
    const browser = window;
    let ready = false;
    let sequence = 0;
    let currentRoute = null;

    const openRoute = async (route, isCurrent) => {
        await navigation.setView(route.view);
        if (!isCurrent() || !route.projectId) { return; }
        const opened = await projects.openProjectById(route.projectId);
        if (!isCurrent()) { return; }
        if (!opened) {
            showToast('This project is unavailable or you no longer have access.', { type: 'error' });
            return { view: 'projects' };
        }
        if (route.taskId && !tasks.openTask(route.taskId, { notify: false })) {
            showToast('This task is unavailable or could not be loaded. Try refreshing the project.', { type: 'error' });
            return { view: 'projects', projectId: route.projectId };
        }
    };

    const reflect = (route, { replace = false } = {}) => {
        if (!ready) { return; }
        currentRoute = route;
        const path = workspacePath(route);
        if (window.location.pathname !== path || window.location.search) {
            window.history[replace ? 'replaceState' : 'pushState'](null, '', path);
        }
    };

    const navigate = async (route, { replace = false, fromHistory = false } = {}) => {
        if (!ready) { return false; }
        const request = ++sequence;
        currentRoute = route;
        if (!fromHistory) { reflect(route, { replace }); }
        const isCurrent = () => ready && request === sequence;
        try {
            const fallback = await openRoute(route, isCurrent);
            if (!isCurrent()) { return false; }
            if (fallback) {
                return navigate(fallback, { replace: true });
            }
            return true;
        } catch (error) {
            if (isCurrent()) {
                showToast('We could not open that page. Please try again.', { type: 'error' });
            }
            return false;
        }
    };

    const onPopState = () => {
        if (ready) {
            return navigate(parseWorkspacePath(window.location.pathname) ?? { view: 'projects' }, { fromHistory: true });
        }
    };
    browser.addEventListener('popstate', onPopState);

    return {
        navigate,
        reflect,
        async start() {
            ready = true;
            const remembered = takeWorkspaceDestination();
            const route = parseWorkspacePath(window.location.pathname) ?? remembered ?? { view: 'projects' };
            return navigate(route, { replace: true });
        },
        taskOpened(projectId, taskId) {
            sequence += 1;
            reflect({ view: 'projects', projectId, taskId });
        },
        taskClosed(projectId) {
            if (currentRoute?.projectId === projectId && currentRoute.taskId) {
                sequence += 1;
                reflect({ view: 'projects', projectId });
            }
        },
        projectClosed(projectId) {
            if (currentRoute?.projectId === projectId) {
                sequence += 1;
                reflect({ view: 'projects' }, { replace: true });
            }
        },
        clear() {
            ready = false;
            sequence += 1;
            currentRoute = null;
            takeWorkspaceDestination();
            window.history.replaceState(null, '', document.body.dataset.homeUrl ?? '/');
        },
        destroy() {
            ready = false;
            sequence += 1;
            browser.removeEventListener('popstate', onPopState);
        },
    };
};
