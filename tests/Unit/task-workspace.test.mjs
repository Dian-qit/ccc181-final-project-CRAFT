import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { createServer } from 'vite';

class Element {
    constructor() {
        this.children = [];
        this.listeners = new Map();
        this.attributes = new Map();
        this.classList = { add() {}, remove() {}, toggle() {} };
        this.style = { setProperty() {} };
        this.dataset = {};
        this.hidden = false;
        this.open = false;
        this.value = '';
        this.ownText = '';
    }

    set textContent(value) {
        this.ownText = String(value);
        this.children = [];
    }

    get textContent() {
        return this.ownText + this.children.map((child) => child.textContent ?? '').join('');
    }

    addEventListener(name, callback) {
        const callbacks = this.listeners.get(name) ?? [];
        callbacks.push(callback);
        this.listeners.set(name, callbacks);
    }

    append(...children) { this.children.push(...children); }
    replaceChildren(...children) { this.ownText = ''; this.children = children; }
    setAttribute(name, value) { this.attributes.set(name, value); }
    removeAttribute(name) { this.attributes.delete(name); }
    querySelectorAll() { return []; }
    querySelector() { return new Element(); }
    focus() {}
    reset() {}
    showModal() { this.open = true; }

    close() {
        if (this.open) {
            this.open = false;
            for (const callback of this.listeners.get('close') ?? []) {
                callback({ target: this });
            }
        }
    }
}

const project = (id, name) => ({
    id, name, invite_code: 'ABCD1234ABCD1234',
    project_members: [{ user_id: 'student', role: 'leader', profiles: { full_name: 'Student' } }],
});

const taskFor = (projectId, title) => ({
    id: `task-${projectId}`, project_id: projectId, title, created_by: 'student',
    status: 'not_started', description: 'A task', due_date: null,
    task_assignees: [{ user_id: 'student', profiles: { full_name: 'Student' } }],
    task_submissions: [],
});

const projectActivityFor = (title) => [{
    id: title, event_type: 'task_created', task_title: title,
    profiles: { full_name: 'Student' }, created_at: '2026-12-06T08:00:00Z',
}];

let fixtureSequence = 0;

const workspaceFixture = async (context, responder) => {
    const supabaseUrl = `https://workspace-test-${++fixtureSequence}.supabase.example`;
    const html = await readFile(new URL('../../resources/views/auth.blade.php', import.meta.url), 'utf8');
    const elements = new Map([...html.matchAll(/id="([^"]+)"/g)].map((match) => [match[1], new Element()]));
    const navigationButtons = ['projects', 'tasks', 'calendar'].map((view) => {
        const button = elements.get(`workspace-${view}-nav`);
        button.dataset.workspaceView = view;
        return button;
    });
    const previous = {
        document: globalThis.document, window: globalThis.window,
        fetch: globalThis.fetch, BroadcastChannel: globalThis.BroadcastChannel,
    };
    globalThis.BroadcastChannel = undefined;
    globalThis.document = {
        body: new Element(),
        visibilityState: 'visible',
        addEventListener() {},
        removeEventListener() {},
        createElement: () => new Element(),
        createElementNS: () => new Element(),
        querySelector(selector) {
            if (selector === 'meta[name="supabase-url"]') {
                return { content: supabaseUrl };
            }
            if (selector === 'meta[name="supabase-anon-key"]') {
                return { content: 'public-test-key' };
            }
            const element = elements.get(selector.slice(1));
            assert.ok(element, `Unknown workspace element: ${selector}`);
            return element;
        },
        querySelectorAll: (selector) => selector === '[data-workspace-view]' ? navigationButtons : [],
    };
    globalThis.window = {
        location: { href: 'http://localhost/', origin: 'http://localhost', hash: '', search: '' },
        addEventListener() {}, removeEventListener() {}, setTimeout,
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    };
    globalThis.fetch = async (url, options) => {
        const isApiRequest = url.startsWith('/api/v1/');
        if (isApiRequest) {
            assert.equal(new Headers(options.headers).get('Authorization'), 'Bearer user-token');
        }
        const data = await responder(url, options);
        if (data instanceof Response) {
            return data;
        }
        return new Response(JSON.stringify(isApiRequest ? { data } : data), {
            status: 200, headers: { 'Content-Type': 'application/json' },
        });
    };
    const server = await createServer({
        configFile: false, envPrefix: 'TEST_PUBLIC_', logLevel: 'error',
        server: { middlewareMode: true, watch: null }, appType: 'custom',
    });
    context.after(async () => {
        await server.close();
        Object.assign(globalThis, previous);
    });
    const { supabase } = await server.ssrLoadModule('/resources/js/supabase.js');
    await supabase.auth.initialize();
    await supabase.auth.stopAutoRefresh();
    supabase.auth.getSession = async () => ({ data: { session: { access_token: 'user-token' } }, error: null });
    const { initializeTaskWorkspace } = await server.ssrLoadModule('/resources/js/features/taskWorkspace.js');
    const workspace = initializeTaskWorkspace();
    workspace.setUser({ id: 'student' });

    return { workspace, elements, server, supabaseUrl };
};

const navigationFixture = async (context, responder) => {
    const fixture = await workspaceFixture(context, responder);
    const { initializeWorkspaceNavigation } = await fixture.server.ssrLoadModule('/resources/js/features/workspaceNavigation.js');
    const navigation = initializeWorkspaceNavigation({
        onCloseProject: fixture.workspace.closeProject,
        onOpenTask: async () => true,
    });
    navigation.setUser({ id: 'student' });

    return {
        ...fixture,
        navigation,
        showView: (view) => fixture.elements.get(`workspace-${view}-nav`).listeners.get('click')[0](),
    };
};

test('tasks and calendar share cached data and preserve the selected month across navigation', async (context) => {
    const requests = [];
    const { elements, showView } = await navigationFixture(context, (url) => {
        requests.push(url);
        return [taskFor('alpha', 'Cached assignment')];
    });

    await showView('tasks');
    await showView('calendar');
    elements.get('calendar-next').listeners.get('click')[0]();
    const selectedMonth = elements.get('calendar-month-label').textContent;
    await showView('projects');
    await showView('tasks');
    await showView('calendar');

    assert.deepEqual(requests, ['/api/v1/tasks']);
    assert.match(elements.get('workspace-task-list').textContent, /Cached assignment/);
    assert.equal(elements.get('calendar-month-label').textContent, selectedMonth);
    assert.equal(elements.get('workspace-calendar-view').hidden, false);
    assert.equal(elements.get('workspace-tasks-view').hidden, true);
});

test('switching views during an initial load shares one in-flight request', async (context) => {
    let resolveTasks;
    let markStarted;
    const pendingTasks = new Promise((resolve) => { resolveTasks = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    const requests = [];
    const { elements, showView } = await navigationFixture(context, (url) => {
        requests.push(url);
        markStarted();
        return pendingTasks;
    });
    const taskView = showView('tasks');
    await started;

    const calendarView = showView('calendar');
    assert.equal(elements.get('workspace-calendar-view').hidden, false);
    assert.ok(elements.get('workspace-calendar-grid').children.length > 0);
    resolveTasks([taskFor('alpha', 'Shared request')]);
    await Promise.all([taskView, calendarView]);

    assert.deepEqual(requests, ['/api/v1/tasks']);
    assert.match(elements.get('workspace-task-list').textContent, /Shared request/);
    assert.equal(elements.get('workspace-calendar-message').textContent, '');
});

test('an expired cache stays visible during a failed refresh and retries on the next visit', async (context) => {
    let requestCount = 0;
    let rejectRefresh;
    const refresh = new Promise((resolve, reject) => { rejectRefresh = reject; });
    const { elements, showView } = await navigationFixture(context, () => {
        requestCount += 1;
        return requestCount === 2 ? refresh : [taskFor('alpha', `Assignment ${requestCount}`)];
    });
    let time = 1_000;
    context.mock.method(Date, 'now', () => time);
    await showView('tasks');
    time += 30_001;

    const pendingRefresh = showView('calendar');
    assert.match(elements.get('workspace-task-list').textContent, /Assignment 1/);
    assert.equal(elements.get('workspace-tasks-message').textContent, 'Updating your tasks...');
    rejectRefresh(new Error('Temporary connection failure'));
    await pendingRefresh;

    assert.match(elements.get('workspace-task-list').textContent, /Assignment 1/);
    assert.match(elements.get('workspace-calendar-message').textContent, /Temporary connection failure/);
    await showView('tasks');
    assert.equal(requestCount, 3);
    assert.match(elements.get('workspace-task-list').textContent, /Assignment 3/);
    assert.equal(elements.get('workspace-tasks-message').textContent, '');
});

test('a successful edit invalidates shared tasks without blanking the existing data', async (context) => {
    let taskRequests = 0;
    let resolveRefresh;
    const refresh = new Promise((resolve) => { resolveRefresh = resolve; });
    const { server, elements, showView } = await navigationFixture(context, (url, options) => {
        if (options.method === 'PATCH') {
            return { id: 'task-alpha' };
        }
        taskRequests += 1;
        return taskRequests === 1 ? [taskFor('alpha', 'Before edit')] : refresh;
    });
    const { apiRequest } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    await showView('tasks');
    await apiRequest('/tasks/task-alpha/status', { method: 'PATCH', body: { status: 'completed' } });

    const pendingRefresh = showView('calendar');
    assert.match(elements.get('workspace-task-list').textContent, /Before edit/);
    resolveRefresh([{ ...taskFor('alpha', 'After edit'), status: 'completed' }]);
    await pendingRefresh;

    assert.equal(taskRequests, 2);
    assert.match(elements.get('workspace-task-list').textContent, /After edit/);
    assert.match(elements.get('workspace-task-list').textContent, /Completed/);
});

test('a failed edit leaves the fresh shared cache valid', async (context) => {
    let taskRequests = 0;
    const { server, showView } = await navigationFixture(context, (url, options) => {
        if (options.method === 'PATCH') {
            return new Response(JSON.stringify({ message: 'Not allowed' }), { status: 403 });
        }
        taskRequests += 1;
        return [];
    });
    const { apiRequest } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    await showView('tasks');

    const { error } = await apiRequest('/tasks/task-alpha/status', { method: 'PATCH', body: { status: 'completed' } });
    await showView('calendar');

    assert.equal(error.status, 403);
    assert.equal(taskRequests, 1);
});

test('a task response from before an edit is replaced with a fresh request', async (context) => {
    let resolveOldTasks;
    let markStarted;
    const oldTasks = new Promise((resolve) => { resolveOldTasks = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    let taskRequests = 0;
    const { server, elements, showView } = await navigationFixture(context, (url, options) => {
        if (options.method === 'PATCH') {
            return { id: 'task-alpha' };
        }
        taskRequests += 1;
        markStarted();
        return taskRequests === 1 ? oldTasks : [taskFor('alpha', 'Current assignment')];
    });
    const { apiRequest } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    const pendingLoad = showView('tasks');
    await started;

    await apiRequest('/tasks/task-alpha/status', { method: 'PATCH', body: { status: 'completed' } });
    resolveOldTasks([taskFor('alpha', 'Outdated assignment')]);
    await pendingLoad;

    assert.equal(taskRequests, 2);
    assert.match(elements.get('workspace-task-list').textContent, /Current assignment/);
    assert.doesNotMatch(elements.get('workspace-task-list').textContent, /Outdated assignment/);
});

test('switching accounts clears cached tasks and rejects the previous account response', async (context) => {
    let resolveOldTasks;
    let markRefreshStarted;
    const oldTasks = new Promise((resolve) => { resolveOldTasks = resolve; });
    const refreshStarted = new Promise((resolve) => { markRefreshStarted = resolve; });
    let taskRequests = 0;
    const { navigation, elements, showView } = await navigationFixture(context, () => {
        taskRequests += 1;
        if (taskRequests === 2) {
            markRefreshStarted();
        }
        return taskRequests === 2 ? oldTasks : [taskFor('alpha', taskRequests === 1 ? 'First account' : 'Second account')];
    });
    let time = 1_000;
    context.mock.method(Date, 'now', () => time);
    await showView('tasks');
    time += 30_001;
    const oldRefresh = showView('calendar');
    await refreshStarted;

    navigation.clear();
    navigation.setUser({ id: 'other-student' });
    assert.equal(elements.get('workspace-task-list').textContent, '');
    await showView('tasks');
    resolveOldTasks([taskFor('alpha', 'Private old account response')]);
    await oldRefresh;

    assert.equal(taskRequests, 3);
    assert.match(elements.get('workspace-task-list').textContent, /Second account/);
    assert.doesNotMatch(elements.get('workspace-task-list').textContent, /First account|Private old account response/);
});

test('project cards remain visible while a refresh is pending', async (context) => {
    let resolveProjects;
    const pendingProjects = new Promise((resolve) => { resolveProjects = resolve; });
    const { server, elements } = await workspaceFixture(context, () => pendingProjects);
    const { initializeProjectWorkspace } = await server.ssrLoadModule('/resources/js/features/projectWorkspace.js');
    const projects = initializeProjectWorkspace({ onOpenProject() {} });
    projects.setUser({ id: 'student' });
    projects.setProjects([project('alpha', 'Existing project')]);

    const refresh = projects.loadProjects();
    assert.match(elements.get('projects-list').textContent, /Existing project/);
    assert.equal(elements.get('project-count').textContent, '1 project');
    resolveProjects([project('beta', 'Updated project')]);
    await refresh;

    assert.match(elements.get('projects-list').textContent, /Updated project/);
    assert.doesNotMatch(elements.get('projects-list').textContent, /Existing project/);
});

test('the split workspace loads tasks through Laravel and opens task details', async (context) => {
    const requests = [];
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        requests.push(url);
        return url.endsWith('/tasks') ? [taskFor('alpha', 'Write the report')] : [];
    });

    await workspace.openProject(project('alpha', 'Capstone'));

    assert.deepEqual(requests, ['/api/v1/projects/alpha/tasks']);
    assert.equal(elements.get('selected-project-title').textContent, 'Capstone');
    assert.equal(elements.get('task-message').textContent, '');
    assert.match(elements.get('task-board').textContent, /Write the report/);
    assert.equal(workspace.openTask('task-alpha'), true);
    assert.equal(elements.get('task-details-dialog').open, true);
    assert.match(elements.get('task-details-content').textContent, /Submit work/);

    await elements.get('project-activity-tab').listeners.get('click')[0]();
    assert.deepEqual(requests, ['/api/v1/projects/alpha/tasks', '/api/v1/projects/alpha/activity']);
    assert.equal(elements.get('activity-message').textContent, 'No activity yet. Task updates will appear here.');

    await elements.get('project-activity-tab').listeners.get('click')[0]();
    assert.equal(requests.length, 2);

    workspace.closeProject();

    assert.equal(elements.get('project-detail-panel').hidden, true);
    assert.equal(elements.get('project-overview').hidden, false);
    assert.equal(elements.get('task-board').textContent, '');
});

test('late task responses cannot overwrite a newly selected project', async (context) => {
    let resolveFirstProject;
    const delayedTasks = new Promise((resolve) => { resolveFirstProject = resolve; });
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        if (url === '/api/v1/projects/alpha/tasks') {
            return delayedTasks;
        }
        return url.endsWith('/tasks') ? [taskFor('beta', 'Second project task')] : [];
    });

    const firstLoad = workspace.openProject(project('alpha', 'First project'));
    await workspace.openProject(project('beta', 'Second project'));
    resolveFirstProject([taskFor('alpha', 'Stale first project task')]);
    await firstLoad;

    assert.equal(elements.get('selected-project-title').textContent, 'Second project');
    assert.equal(elements.get('task-message').textContent, '');
    assert.match(elements.get('task-board').textContent, /Second project task/);
    assert.doesNotMatch(elements.get('task-board').textContent, /Stale first project task/);
});

test('activity loads lazily and ignores responses from a previously opened project', async (context) => {
    let resolveActivity;
    const delayedActivity = new Promise((resolve) => { resolveActivity = resolve; });
    const activityFor = (title) => [{
        id: title, event_type: 'task_created', task_title: title,
        profiles: { full_name: 'Student' }, created_at: '2026-12-06T08:00:00Z',
    }];
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        if (url === '/api/v1/projects/alpha/activity') {
            return delayedActivity;
        }
        return url.endsWith('/activity') ? activityFor('Current task') : [];
    });

    await workspace.openProject(project('alpha', 'First project'));
    const firstActivity = elements.get('project-activity-tab').listeners.get('click')[0]();
    await workspace.openProject(project('beta', 'Second project'));
    await elements.get('project-activity-tab').listeners.get('click')[0]();
    resolveActivity(activityFor('Stale task'));
    await firstActivity;

    assert.match(elements.get('activity-list').textContent, /Current task/);
    assert.doesNotMatch(elements.get('activity-list').textContent, /Stale task/);
});

test('reopening projects restores their own cached tasks and activity without refetching', async (context) => {
    const requests = [];
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        requests.push(url);
        const projectId = url.includes('/alpha/') ? 'alpha' : 'beta';
        return url.endsWith('/activity')
            ? projectActivityFor(`${projectId} activity`)
            : [taskFor(projectId, `${projectId} assignment`)];
    });
    await workspace.openProject(project('alpha', 'First project'));
    await elements.get('project-activity-tab').listeners.get('click')[0]();
    workspace.closeProject();
    await workspace.openProject(project('beta', 'Second project'));
    await elements.get('project-activity-tab').listeners.get('click')[0]();

    const reopened = workspace.openProject(project('alpha', 'First project'));
    assert.match(elements.get('task-board').textContent, /alpha assignment/);
    assert.match(elements.get('activity-list').textContent, /alpha activity/);
    await reopened;
    await elements.get('project-activity-tab').listeners.get('click')[0]();
    await elements.get('project-tasks-tab').listeners.get('click')[0]();

    assert.deepEqual(requests, [
        '/api/v1/projects/alpha/tasks', '/api/v1/projects/alpha/activity',
        '/api/v1/projects/beta/tasks', '/api/v1/projects/beta/activity',
    ]);
    assert.doesNotMatch(elements.get('task-board').textContent, /beta assignment/);
    assert.doesNotMatch(elements.get('activity-list').textContent, /beta activity/);
});

test('reopening a project during its task load reuses the in-flight request', async (context) => {
    let resolveTasks;
    let markStarted;
    const pendingTasks = new Promise((resolve) => { resolveTasks = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    const requests = [];
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        requests.push(url);
        markStarted();
        return pendingTasks;
    });
    const firstOpen = workspace.openProject(project('alpha', 'Capstone'));
    await started;

    workspace.closeProject();
    const secondOpen = workspace.openProject(project('alpha', 'Capstone'));
    resolveTasks([taskFor('alpha', 'Shared project request')]);
    await Promise.all([firstOpen, secondOpen]);

    assert.deepEqual(requests, ['/api/v1/projects/alpha/tasks']);
    assert.match(elements.get('task-board').textContent, /Shared project request/);
    assert.equal(elements.get('task-message').textContent, '');
});

test('switching away from activity and back during loading shares the pending request', async (context) => {
    let resolveActivity;
    let markStarted;
    const pendingActivity = new Promise((resolve) => { resolveActivity = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    const requests = [];
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        requests.push(url);
        if (url.endsWith('/activity')) {
            markStarted();
            return pendingActivity;
        }
        return [];
    });
    await workspace.openProject(project('alpha', 'Capstone'));
    const firstVisit = elements.get('project-activity-tab').listeners.get('click')[0]();
    await started;

    await elements.get('project-tasks-tab').listeners.get('click')[0]();
    const secondVisit = elements.get('project-activity-tab').listeners.get('click')[0]();
    resolveActivity(projectActivityFor('Shared activity request'));
    await Promise.all([firstVisit, secondVisit]);

    assert.deepEqual(requests, ['/api/v1/projects/alpha/tasks', '/api/v1/projects/alpha/activity']);
    assert.match(elements.get('activity-list').textContent, /Shared activity request/);
    assert.equal(elements.get('activity-message').textContent, '');
});

for (const section of ['tasks', 'activity']) {
    test(`expired project ${section} remain visible after a failed refresh and retry on the next visit`, async (context) => {
        let requestCount = 0;
        let rejectRefresh;
        const refresh = new Promise((resolve, reject) => { rejectRefresh = reject; });
        const { workspace, elements } = await workspaceFixture(context, (url) => {
            if (!url.endsWith(`/${section}`)) {
                return [];
            }
            requestCount += 1;
            if (requestCount === 2) {
                return refresh;
            }
            return section === 'tasks'
                ? [taskFor('alpha', `Assignment ${requestCount}`)]
                : projectActivityFor(`Assignment ${requestCount}`);
        });
        let time = 1_000;
        context.mock.method(Date, 'now', () => time);
        await workspace.openProject(project('alpha', 'Capstone'));
        const selectSection = () => elements.get(`project-${section}-tab`).listeners.get('click')[0]();
        await selectSection();
        const content = elements.get(section === 'tasks' ? 'task-board' : 'activity-list');
        const message = elements.get(section === 'tasks' ? 'task-message' : 'activity-message');
        time += 30_001;

        const pendingRefresh = selectSection();
        assert.match(content.textContent, /Assignment 1/);
        rejectRefresh(new Error('Temporary connection failure'));
        await pendingRefresh;

        assert.match(content.textContent, /Assignment 1/);
        assert.match(message.textContent, /Temporary connection failure/);
        await selectSection();
        assert.equal(requestCount, 3);
        assert.match(content.textContent, /Assignment 3/);
        assert.equal(message.textContent, '');
    });
}

test('an edit invalidates cached project tasks and activity immediately', async (context) => {
    const reads = [];
    let edited = false;
    const { workspace, elements, server } = await workspaceFixture(context, (url, options) => {
        if (options.method === 'PATCH') {
            edited = true;
            return { id: 'task-alpha' };
        }
        reads.push(url);
        const title = edited ? 'Updated assignment' : 'Original assignment';
        return url.endsWith('/activity') ? projectActivityFor(title) : [taskFor('alpha', title)];
    });
    const { apiRequest } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    await workspace.openProject(project('alpha', 'Capstone'));
    await elements.get('project-activity-tab').listeners.get('click')[0]();

    await apiRequest('/tasks/task-alpha/status', { method: 'PATCH', body: { status: 'completed' } });
    await elements.get('project-tasks-tab').listeners.get('click')[0]();
    await elements.get('project-activity-tab').listeners.get('click')[0]();

    assert.deepEqual(reads, [
        '/api/v1/projects/alpha/tasks', '/api/v1/projects/alpha/activity',
        '/api/v1/projects/alpha/tasks', '/api/v1/projects/alpha/activity',
    ]);
    assert.match(elements.get('task-board').textContent, /Updated assignment/);
    assert.match(elements.get('activity-list').textContent, /Updated assignment/);
});

test('an edit during a project request prevents caching the outdated response', async (context) => {
    let resolveOldTasks;
    let markStarted;
    const pendingTasks = new Promise((resolve) => { resolveOldTasks = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    let taskRequests = 0;
    const { workspace, elements, server } = await workspaceFixture(context, (url, options) => {
        if (options.method === 'PATCH') {
            return { id: 'task-alpha' };
        }
        taskRequests += 1;
        markStarted();
        return taskRequests === 1 ? pendingTasks : [taskFor('alpha', 'Current assignment')];
    });
    const { apiRequest } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    const firstOpen = workspace.openProject(project('alpha', 'Capstone'));
    await started;

    await apiRequest('/tasks/task-alpha/status', { method: 'PATCH', body: { status: 'completed' } });
    resolveOldTasks([taskFor('alpha', 'Old assignment')]);
    await firstOpen;
    workspace.closeProject();
    await workspace.openProject(project('alpha', 'Capstone'));

    assert.equal(taskRequests, 2);
    assert.match(elements.get('task-board').textContent, /Current assignment/);
    assert.doesNotMatch(elements.get('task-board').textContent, /Old assignment/);
});

test('changing accounts clears project caches and ignores old activity responses', async (context) => {
    let resolveOldActivity;
    let markStarted;
    const pendingActivity = new Promise((resolve) => { resolveOldActivity = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    let taskRequests = 0;
    let activityRequests = 0;
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        if (url.endsWith('/activity')) {
            activityRequests += 1;
            markStarted();
            return activityRequests === 1 ? pendingActivity : projectActivityFor('Second account activity');
        }
        taskRequests += 1;
        return [taskFor('alpha', taskRequests === 1 ? 'First account task' : 'Second account task')];
    });
    await workspace.openProject(project('alpha', 'Capstone'));
    const oldActivity = elements.get('project-activity-tab').listeners.get('click')[0]();
    await started;

    workspace.setUser(null);
    workspace.setUser({ id: 'other-student' });
    assert.equal(elements.get('task-board').textContent, '');
    await workspace.openProject(project('alpha', 'Capstone'));
    await elements.get('project-activity-tab').listeners.get('click')[0]();
    resolveOldActivity(projectActivityFor('Private old activity'));
    await oldActivity;

    assert.equal(taskRequests, 2);
    assert.equal(activityRequests, 2);
    assert.match(elements.get('task-board').textContent, /Second account task/);
    assert.doesNotMatch(elements.get('task-board').textContent, /First account task/);
    assert.match(elements.get('activity-list').textContent, /Second account activity/);
    assert.doesNotMatch(elements.get('activity-list').textContent, /Private old activity/);
});

test('empty project tasks and activity are cached when returning to their tabs', async (context) => {
    const requests = [];
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        requests.push(url);
        return [];
    });
    await workspace.openProject(project('alpha', 'Empty project'));
    await elements.get('project-activity-tab').listeners.get('click')[0]();
    workspace.closeProject();

    await workspace.openProject(project('alpha', 'Empty project'));
    await elements.get('project-activity-tab').listeners.get('click')[0]();
    await elements.get('project-tasks-tab').listeners.get('click')[0]();

    assert.deepEqual(requests, ['/api/v1/projects/alpha/tasks', '/api/v1/projects/alpha/activity']);
    assert.equal(elements.get('empty-tasks').hidden, false);
    assert.equal(elements.get('activity-message').textContent, 'No activity yet. Task updates will appear here.');
});

test('authentication uses one bootstrap request and renders its preloaded projects', async (context) => {
    const requests = [];
    const { server, elements } = await workspaceFixture(context, (url) => {
        requests.push(url);
        assert.equal(url, '/api/v1/workspace');
        return { user: { id: 'student' }, projects: [project('alpha', 'Preloaded project')] };
    });
    const { initializeAuthentication } = await server.ssrLoadModule('/resources/js/features/authentication.js');
    const { initializeProjectWorkspace } = await server.ssrLoadModule('/resources/js/features/projectWorkspace.js');
    const projects = initializeProjectWorkspace({ onOpenProject() {} });

    await new Promise((resolve) => {
        initializeAuthentication({
            onAuthenticated(user, initialProjects) {
                projects.setUser(user);
                projects.setProjects(initialProjects);
                resolve();
            },
            onSignedOut() {},
        });
    });

    assert.deepEqual(requests, ['/api/v1/workspace']);
    assert.equal(elements.get('dashboard-panel').hidden, false);
    assert.match(elements.get('projects-list').textContent, /Preloaded project/);
    assert.equal(elements.get('project-count').textContent, '1 project');
});

test('signup and login switch screens, use Google, and recover from connection errors', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => assert.fail('Guest authentication must not fetch workspace data'));
    const { supabase } = await server.ssrLoadModule('/resources/js/supabase.js');
    supabase.auth.getSession = async () => ({ data: { session: null }, error: null });
    const oauthRequests = [];
    supabase.auth.signInWithOAuth = async (options) => {
        oauthRequests.push(options);
        return { error: new Error('Google connection failed. Please try again.') };
    };
    const signupTrigger = new Element();
    signupTrigger.dataset.openAuth = 'signup';
    const loginTrigger = new Element();
    loginTrigger.dataset.openAuth = 'login';
    const querySelectorAll = document.querySelectorAll;
    document.querySelectorAll = (selector) => selector === '[data-open-auth]'
        ? [signupTrigger, loginTrigger]
        : querySelectorAll(selector);
    const { initializeAuthentication } = await server.ssrLoadModule('/resources/js/features/authentication.js');
    initializeAuthentication({ onAuthenticated() { assert.fail('Guest must remain signed out'); }, onSignedOut() {} });
    const click = (element) => element.listeners.get('click')[0]();

    click(signupTrigger);

    assert.equal(elements.get('auth-panel').hidden, false);
    assert.equal(elements.get('account-workspace').hidden, false);
    assert.equal(elements.get('login-heading').textContent, 'Create your account');
    assert.equal(elements.get('google-button-label').textContent, 'Sign up with Google');
    assert.equal(elements.get('auth-mode-toggle').textContent, 'Log in');

    await click(elements.get('google-auth-button'));

    assert.equal(elements.get('form-message').textContent, 'Google connection failed. Please try again.');
    assert.equal(elements.get('google-auth-button').disabled, false);
    assert.equal(elements.get('google-button-label').textContent, 'Sign up with Google');

    click(elements.get('auth-mode-toggle'));

    assert.equal(elements.get('login-heading').textContent, 'Welcome back');
    assert.equal(elements.get('google-button-label').textContent, 'Log in with Google');
    assert.equal(elements.get('auth-mode-toggle').textContent, 'Sign up');
    assert.equal(elements.get('form-message').textContent, '');

    await click(elements.get('google-auth-button'));

    assert.deepEqual(oauthRequests, [
        { provider: 'google', options: { redirectTo: 'http://localhost' } },
        { provider: 'google', options: { redirectTo: 'http://localhost' } },
    ]);
    assert.equal(elements.get('google-button-label').textContent, 'Log in with Google');

    click(elements.get('auth-mode-toggle'));
    assert.equal(elements.get('login-heading').textContent, 'Create your account');

    click(elements.get('close-auth'));
    assert.equal(elements.get('auth-panel').hidden, true);
    assert.equal(elements.get('account-workspace').hidden, true);
    assert.equal(elements.get('auth-intro').inert, false);

    click(loginTrigger);
    assert.equal(elements.get('auth-panel').hidden, false);
    assert.equal(elements.get('login-heading').textContent, 'Welcome back');
    assert.equal(elements.get('form-message').textContent, '');
});

test('preloaded projects cannot be replaced by an older in-flight project response', async (context) => {
    let resolveProjects;
    const delayedProjects = new Promise((resolve) => { resolveProjects = resolve; });
    const { server, elements } = await workspaceFixture(context, () => delayedProjects);
    const { initializeProjectWorkspace } = await server.ssrLoadModule('/resources/js/features/projectWorkspace.js');
    const projects = initializeProjectWorkspace({ onOpenProject() {} });
    projects.setUser({ id: 'student' });

    const pendingLoad = projects.loadProjects();
    projects.setProjects([project('beta', 'Fresh projects')]);
    resolveProjects([project('alpha', 'Old projects')]);
    await pendingLoad;

    assert.match(elements.get('projects-list').textContent, /Fresh projects/);
    assert.doesNotMatch(elements.get('projects-list').textContent, /Old projects/);
});

test('late project responses cannot repopulate the workspace after logout', async (context) => {
    let resolveProjects;
    const delayedProjects = new Promise((resolve) => { resolveProjects = resolve; });
    const { server, elements } = await workspaceFixture(context, () => delayedProjects);
    const { initializeProjectWorkspace } = await server.ssrLoadModule('/resources/js/features/projectWorkspace.js');
    const projects = initializeProjectWorkspace({ onOpenProject() {} });
    projects.setUser({ id: 'student' });

    const pendingLoad = projects.loadProjects();
    projects.clear();
    resolveProjects([project('alpha', 'Private project')]);
    await pendingLoad;

    assert.equal(elements.get('projects-list').textContent, '');
    assert.equal(elements.get('project-count').textContent, '');
});

test('task form submissions send only task input to the Laravel API', async (context) => {
    const writes = [];
    const activityRequests = [];
    const { workspace, elements } = await workspaceFixture(context, (url, options) => {
        if (url.endsWith('/activity')) {
            activityRequests.push(url);
        }
        if (options.method === 'POST') {
            writes.push({ url, body: JSON.parse(options.body) });
            return 'task-alpha';
        }
        return url.endsWith('/tasks') ? [taskFor('alpha', 'Draft')] : [];
    });
    await workspace.openProject(project('alpha', 'Capstone'));
    elements.get('task-title').value = 'Updated report';
    elements.get('task-status').value = 'not_started';

    await elements.get('task-form').listeners.get('submit')[0]({ preventDefault() {} });

    assert.equal(writes[0].url, '/api/v1/projects/alpha/tasks');
    assert.equal(writes[0].body.title, 'Updated report');
    assert.deepEqual(writes[0].body.assignee_ids, []);
    assert.equal('created_by' in writes[0].body, false);
    assert.equal(elements.get('task-message').textContent, 'Task created.');
    assert.deepEqual(activityRequests, []);
});

const uploadPlan = (supabaseUrl) => ({
    ticket: 'server-authorized-ticket', bucket: 'craft-task-deliverables',
    submission_id: 'submission-alpha',
    files: [{
        file_name: 'report.pdf', file_size: 8, content_type: 'application/pdf',
        storage_path: 'alpha/student/submission-alpha/file',
        upload_url: `${supabaseUrl}/storage/v1/object/upload/sign/craft-task-deliverables/alpha/student/submission-alpha/file?token=signed-upload`,
    }],
});

test('files transfer with server-issued signatures before Laravel registers the submission', async (context) => {
    const requests = [];
    let plan;
    const { server, supabaseUrl } = await workspaceFixture(context, (url, options) => {
        requests.push({ url, method: options.method, body: options.body });
        if (url.endsWith('/submission-uploads')) {
            return plan;
        }
        if (url.includes('/object/upload/sign/')) {
            return { Key: 'file', Id: 'uploaded-file' };
        }
        return 'submission-alpha';
    });
    plan = uploadPlan(supabaseUrl);
    const { submitTaskFiles } = await server.ssrLoadModule('/resources/js/services/submissionService.js');

    const result = await submitTaskFiles('alpha', [new File(['filedata'], 'report.pdf')]);

    assert.equal(result, 'submission-alpha');
    assert.deepEqual(JSON.parse(requests[0].body).files, [{ file_name: 'report.pdf', file_size: 8 }]);
    assert.equal(requests[1].method, 'PUT');
    assert.match(requests[1].url, /token=signed-upload/);
    assert.equal(requests[2].url, '/api/v1/tasks/alpha/submissions');
    assert.deepEqual(JSON.parse(requests[2].body), { ticket: 'server-authorized-ticket' });
});

test('failed storage transfers request cleanup through Laravel', async (context) => {
    const cleanup = [];
    let plan;
    const { server, supabaseUrl } = await workspaceFixture(context, (url, options) => {
        if (options.method === 'DELETE') {
            cleanup.push(JSON.parse(options.body));
            return null;
        }
        if (url.endsWith('/submission-uploads')) {
            return plan;
        }
        return new Response(JSON.stringify({ message: 'Upload failed' }), { status: 403 });
    });
    plan = uploadPlan(supabaseUrl);
    const { submitTaskFiles } = await server.ssrLoadModule('/resources/js/services/submissionService.js');

    await assert.rejects(submitTaskFiles('alpha', [new File(['filedata'], 'report.pdf')]));

    assert.deepEqual(cleanup, [{ ticket: 'server-authorized-ticket' }]);
});
