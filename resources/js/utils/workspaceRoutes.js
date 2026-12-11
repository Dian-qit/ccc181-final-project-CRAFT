const destinationKey = 'craft-workspace-destination';
const identifierPattern = /^[a-zA-Z0-9-]+$/;

const paths = () => ({
    projects: document.body.dataset.projectsUrl ?? '/projects',
    tasks: document.body.dataset.tasksUrl ?? '/tasks',
    calendar: document.body.dataset.calendarUrl ?? '/calendar',
    project: document.body.dataset.projectUrl ?? '/projects/__PROJECT__',
    task: document.body.dataset.taskUrl ?? '/projects/__PROJECT__/tasks/__TASK__',
});

export const workspacePath = ({ view = 'projects', projectId, taskId } = {}) => {
    const templates = paths();
    if (projectId) {
        if (!identifierPattern.test(projectId) || (taskId && !identifierPattern.test(taskId))) {
            throw new Error('Invalid workspace destination.');
        }
        return (taskId ? templates.task : templates.project)
            .replace('__PROJECT__', encodeURIComponent(projectId))
            .replace('__TASK__', encodeURIComponent(taskId ?? ''));
    }
    return templates[view] ?? templates.projects;
};

export const parseWorkspacePath = (pathname = '') => {
    const path = pathname.replace(/\/$/, '');
    const templates = paths();
    for (const view of ['projects', 'tasks', 'calendar']) {
        if (path === templates[view]) {
            return { view };
        }
    }
    for (const name of ['task', 'project']) {
        const pattern = templates[name].replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
            .replace('__PROJECT__', '([a-zA-Z0-9-]+)').replace('__TASK__', '([a-zA-Z0-9-]+)');
        const match = path.match(new RegExp(`^${pattern}$`));
        if (match) {
            return { view: 'projects', projectId: match[1], ...(match[2] ? { taskId: match[2] } : {}) };
        }
    }
    return null;
};

export const rememberWorkspaceDestination = () => {
    if (parseWorkspacePath(window.location.pathname)) {
        try {
            window.sessionStorage?.setItem(destinationKey, window.location.pathname);
        } catch {
            // Direct links still work when browser storage is unavailable.
        }
    }
};

export const takeWorkspaceDestination = () => {
    try {
        const destination = window.sessionStorage?.getItem(destinationKey);
        window.sessionStorage?.removeItem(destinationKey);
        return destination ? parseWorkspacePath(destination) : null;
    } catch {
        return null;
    }
};

export const followWorkspaceLink = (event, follow) => {
    if (event && (event.button > 0 || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey)) {
        return;
    }
    event?.preventDefault();
    return follow();
};
