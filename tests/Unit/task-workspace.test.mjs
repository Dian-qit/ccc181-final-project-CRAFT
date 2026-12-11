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

    append(...children) {
        for (const child of children) {
            child.remove?.();
            child.parentElement = this;
            this.children.push(child);
        }
    }
    remove() {
        if (this.parentElement) {
            this.parentElement.children = this.parentElement.children.filter((child) => child !== this);
            this.parentElement = null;
        }
    }
    contains(element) { return element === this || this.children.some((child) => child.contains?.(element)); }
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

const workspaceFixture = async (context, responder, callbacks = {}) => {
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
        location: { href: 'http://localhost/', origin: 'http://localhost', pathname: '/', hash: '', search: '' },
        addEventListener() {}, removeEventListener() {}, setTimeout,
        localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    };
    browserHistoryFixture();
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
    const { initializeToastNotifications } = await server.ssrLoadModule('/resources/js/features/toastNotifications.js');
    const notifications = initializeToastNotifications();
    context.after(async () => {
        notifications.destroy();
        await server.close();
        Object.assign(globalThis, previous);
    });
    const { supabase } = await server.ssrLoadModule('/resources/js/supabase.js');
    await supabase.auth.initialize();
    await supabase.auth.stopAutoRefresh();
    supabase.auth.getSession = async () => ({ data: { session: { access_token: 'user-token' } }, error: null });
    const { initializeTaskWorkspace } = await server.ssrLoadModule('/resources/js/features/taskWorkspace.js');
    const workspace = initializeTaskWorkspace(callbacks);
    workspace.setUser({ id: 'student' });

    return { workspace, elements, server, supabaseUrl };
};

const navigationFixture = async (context, responder, callbacks = {}) => {
    let navigation;
    const fixture = await workspaceFixture(context, responder, { onTaskSaved: () => navigation.refresh() });
    const { initializeWorkspaceNavigation } = await fixture.server.ssrLoadModule('/resources/js/features/workspaceNavigation.js');
    navigation = initializeWorkspaceNavigation({
        onCloseProject: fixture.workspace.closeProject,
        onOpenTask: async () => true,
        onCreateTask: fixture.workspace.openCalendarTaskForm,
        ...callbacks,
    });
    navigation.setUser({ id: 'student' });

    return {
        ...fixture,
        navigation,
        showView: (view) => fixture.elements.get(`workspace-${view}-nav`).listeners.get('click')[0](),
    };
};

const browserHistoryFixture = (path = '/') => {
    const listeners = new Map();
    const entries = [path];
    const storage = new Map();
    let index = 0;
    const visit = (destination) => {
        const url = new URL(destination, 'http://localhost');
        window.location = { href: url.href, origin: url.origin, pathname: url.pathname, hash: url.hash, search: url.search };
    };
    visit(path);
    window.addEventListener = (event, listener) => {
        listeners.set(event, [...(listeners.get(event) ?? []), listener]);
    };
    window.removeEventListener = (event, listener) => {
        listeners.set(event, (listeners.get(event) ?? []).filter((candidate) => candidate !== listener));
    };
    window.sessionStorage = {
        getItem: (key) => storage.get(key) ?? null,
        setItem: (key, value) => storage.set(key, value),
        removeItem: (key) => storage.delete(key),
    };
    const move = async (direction) => {
        index += direction;
        visit(entries[index]);
        await Promise.all((listeners.get('popstate') ?? []).map((listener) => listener({})));
    };
    window.history = {
        pushState(data, unused, destination) {
            entries.splice(index + 1);
            entries.push(destination);
            index += 1;
            visit(destination);
        },
        replaceState(data, unused, destination) { entries[index] = destination; visit(destination); },
        back: () => move(-1),
        forward: () => move(1),
    };
    return { history: window.history, storage, entries, visit };
};

const routingFixture = async (context, responder, { path = '/projects', initialProjects = [project('alpha', 'Shared project')] } = {}) => {
    let routing;
    const fixture = await workspaceFixture(context, responder, {
        onNavigateProjects: () => routing.navigate({ view: 'projects' }),
        onProjectClosed: (projectId) => routing?.projectClosed(projectId),
        onTaskOpened: (projectId, taskId) => routing?.taskOpened(projectId, taskId),
        onTaskClosed: (projectId) => routing?.taskClosed(projectId),
    });
    const browser = browserHistoryFixture(path);
    const { initializeProjectWorkspace } = await fixture.server.ssrLoadModule('/resources/js/features/projectWorkspace.js');
    const { initializeWorkspaceNavigation } = await fixture.server.ssrLoadModule('/resources/js/features/workspaceNavigation.js');
    const { createWorkspaceRouting } = await fixture.server.ssrLoadModule('/resources/js/features/workspaceRouting.js');
    const projects = initializeProjectWorkspace({
        onOpenProject: fixture.workspace.openProject,
        onNavigateProject: (item) => routing.navigate({ view: 'projects', projectId: item.id }),
        onProjectsLoaded: fixture.workspace.reconcileProjects,
    });
    const navigation = initializeWorkspaceNavigation({
        onCloseProject: () => fixture.workspace.closeProject({ notify: false }),
        onNavigateView: (view) => routing.navigate({ view }),
        onNavigateTask: (projectId, taskId) => routing.navigate({ view: 'projects', projectId, taskId }),
    });
    projects.setUser({ id: 'student' });
    navigation.setUser({ id: 'student' });
    projects.setProjects(initialProjects);
    routing = createWorkspaceRouting({ navigation, projects, tasks: fixture.workspace });
    context.after(() => routing.destroy());
    return { ...fixture, ...browser, routing, projects, navigation };
};

test('a refreshed task URL opens its authorized project and task without adding a history entry', async (context) => {
    const requests = [];
    const { routing, elements, entries } = await routingFixture(context, (url) => {
        requests.push(url);
        return [taskFor('alpha', 'Shared task')];
    }, { path: '/projects/alpha/tasks/task-alpha' });

    await routing.start();

    assert.deepEqual(requests, ['/api/v1/projects/alpha/tasks']);
    assert.equal(elements.get('project-detail-panel').hidden, false);
    assert.equal(elements.get('task-details-dialog').open, true);
    assert.match(elements.get('task-details-content').textContent, /Shared task/);
    assert.deepEqual(entries, ['/projects/alpha/tasks/task-alpha']);
});

test('project links, task dialogs, and browser Back and Forward stay in sync', async (context) => {
    const { routing, workspace, elements, history, entries } = await routingFixture(context, () => [taskFor('alpha', 'Linked task')]);
    await routing.start();
    const link = elements.get('projects-list').children[0].children[0];
    assert.equal(link.href, '/projects/alpha');
    const click = link.listeners.get('click')[0];
    await click({ ctrlKey: true });
    assert.equal(window.location.pathname, '/projects');
    let prevented = false;
    await click({ preventDefault() { prevented = true; } });
    assert.equal(prevented, true);
    assert.equal(window.location.pathname, '/projects/alpha');
    workspace.openTask('task-alpha');
    assert.equal(window.location.pathname, '/projects/alpha/tasks/task-alpha');

    await history.back();
    assert.equal(window.location.pathname, '/projects/alpha');
    assert.equal(elements.get('task-details-dialog').open, false);
    await history.forward();
    assert.equal(elements.get('task-details-dialog').open, true);
    assert.equal(entries.length, 3);
    elements.get('task-details-dialog').close();
    assert.equal(window.location.pathname, '/projects/alpha');
    await elements.get('workspace-calendar-nav').listeners.get('click')[0]();
    assert.equal(window.location.pathname, '/calendar');
    assert.equal(elements.get('workspace-calendar-view').hidden, false);
    await history.back();
    assert.equal(elements.get('project-detail-panel').hidden, false);
    assert.equal(elements.get('workspace-calendar-view').hidden, true);
});

test('unavailable projects never fetch private tasks and replace the broken destination', async (context) => {
    const { routing, elements, entries } = await routingFixture(context, () => assert.fail('An inaccessible project must not fetch tasks'), {
        path: '/projects/private/tasks/private-task',
    });

    await routing.start();

    assert.equal(window.location.pathname, '/projects');
    assert.equal(elements.get('project-detail-panel').hidden, true);
    assert.equal(elements.get('task-details-dialog').open, false);
    assert.match(elements.get('toast-region').textContent, /unavailable or you no longer have access/);
    assert.deepEqual(entries, ['/projects']);
});

test('a removed task link falls back to its project without leaving a broken history entry', async (context) => {
    const { routing, elements, entries } = await routingFixture(context, () => [], { path: '/projects/alpha/tasks/missing' });

    await routing.start();

    assert.equal(window.location.pathname, '/projects/alpha');
    assert.equal(elements.get('project-detail-panel').hidden, false);
    assert.equal(elements.get('task-details-dialog').open, false);
    assert.match(elements.get('toast-region').textContent, /This task is unavailable/);
    assert.deepEqual(entries, ['/projects/alpha']);
});

test('a slow previous project cannot reopen its task after navigation to another project', async (context) => {
    let finishAlpha;
    let alphaStarted;
    const started = new Promise((resolve) => { alphaStarted = resolve; });
    const pending = new Promise((resolve) => { finishAlpha = resolve; });
    const { routing, elements } = await routingFixture(context, (url) => {
        if (url.includes('/alpha/')) { alphaStarted(); return pending; }
        return [taskFor('beta', 'Current task')];
    }, { initialProjects: [project('alpha', 'Old project'), project('beta', 'Current project')] });
    await routing.start();
    const oldNavigation = routing.navigate({ view: 'projects', projectId: 'alpha', taskId: 'task-alpha' });
    await started;

    await routing.navigate({ view: 'projects', projectId: 'beta', taskId: 'task-beta' });
    finishAlpha([taskFor('alpha', 'Old task')]);
    await oldNavigation;

    assert.equal(window.location.pathname, '/projects/beta/tasks/task-beta');
    assert.match(elements.get('task-details-content').textContent, /Current task/);
    assert.doesNotMatch(elements.get('task-details-content').textContent, /Old task/);
});

test('signing out cancels a pending deep link and browser history cannot reopen private data', async (context) => {
    let finishTasks;
    let tasksStarted;
    const started = new Promise((resolve) => { tasksStarted = resolve; });
    const pending = new Promise((resolve) => { finishTasks = resolve; });
    const { routing, workspace, projects, navigation, elements, history } = await routingFixture(context, () => { tasksStarted(); return pending; });
    await routing.start();
    const opening = routing.navigate({ view: 'projects', projectId: 'alpha', taskId: 'task-alpha' });
    await started;

    routing.clear();
    navigation.clear();
    projects.clear();
    workspace.setUser(null);
    finishTasks([taskFor('alpha', 'Private task')]);
    await opening;
    await history.back();

    assert.equal(elements.get('task-details-dialog').open, false);
    assert.equal(elements.get('project-detail-panel').hidden, true);
    assert.doesNotMatch(elements.get('task-details-content').textContent, /Private task/);
});

test('Google sign-in remembers a shared task destination and consumes it after returning home', async (context) => {
    const { routing, server, storage, visit, elements } = await routingFixture(context, () => [taskFor('alpha', 'After sign in')], {
        path: '/projects/alpha/tasks/task-alpha',
    });
    const { supabase } = await server.ssrLoadModule('/resources/js/supabase.js');
    supabase.auth.signInWithOAuth = async () => ({ error: null });
    const { signInWithGoogle } = await server.ssrLoadModule('/resources/js/services/authService.js');

    await signInWithGoogle();
    visit('/');
    await routing.start();

    assert.equal(window.location.pathname, '/projects/alpha/tasks/task-alpha');
    assert.equal(elements.get('task-details-dialog').open, true);
    assert.equal(storage.size, 0);
});

test('a shared link prompts signed-out visitors to sign in before fetching workspace data', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => assert.fail('Guest links must not fetch private data'));
    browserHistoryFixture('/projects/alpha/tasks/task-alpha');
    const { supabase } = await server.ssrLoadModule('/resources/js/supabase.js');
    supabase.auth.getSession = async () => ({ data: { session: null }, error: null });
    const { initializeAuthentication } = await server.ssrLoadModule('/resources/js/features/authentication.js');

    initializeAuthentication({ onAuthenticated() { assert.fail('Guest must sign in first'); }, onSignedOut() {} });
    await new Promise(setImmediate);

    assert.equal(elements.get('auth-panel').hidden, false);
    assert.equal(elements.get('account-workspace').hidden, false);
    assert.equal(elements.get('login-heading').textContent, 'Welcome back');
    elements.get('close-auth').listeners.get('click')[0]();
    assert.equal(window.location.pathname, '/');
});

test('success notifications pause for hover and keyboard focus before dismissing', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => []);
    const { showToast } = await server.ssrLoadModule('/resources/js/features/toastNotifications.js');
    context.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    showToast('Task created.');
    const region = elements.get('toast-region');
    const toast = region.children[0];
    assert.equal(toast.attributes.get('role'), 'status');

    context.mock.timers.tick(2000);
    toast.listeners.get('pointerenter')[0]();
    context.mock.timers.tick(10000);
    assert.equal(region.children.length, 1);
    toast.listeners.get('focusin')[0]();
    toast.listeners.get('pointerleave')[0]();
    context.mock.timers.tick(10000);
    assert.equal(region.children.length, 1);
    toast.listeners.get('focusout')[0]({ relatedTarget: null });
    context.mock.timers.tick(2999);
    assert.equal(region.children.length, 1);
    context.mock.timers.tick(1);
    assert.equal(region.children.length, 0);
});

test('action errors persist, coalesce duplicates, and keep notification stacks bounded', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => []);
    const { showToast, clearToasts } = await server.ssrLoadModule('/resources/js/features/toastNotifications.js');
    context.mock.timers.enable({ apis: ['setTimeout', 'Date'] });
    const region = elements.get('toast-region');
    showToast('Connection lost.', { type: 'error' });
    showToast('Connection lost.', { type: 'error' });
    context.mock.timers.tick(30000);
    assert.equal(region.children.length, 1);
    assert.equal(region.children[0].attributes.get('role'), 'alert');
    region.children[0].children[2].listeners.get('click')[0]();
    assert.equal(region.children.length, 0);

    for (const message of ['First', 'Second', 'Third', '<img src=x onerror=alert(1)>']) {
        showToast(message);
    }
    assert.equal(region.children.length, 3);
    assert.doesNotMatch(region.textContent, /First/);
    assert.equal(region.children[2].children[1].textContent, '<img src=x onerror=alert(1)>');
    assert.equal(region.children[2].children[1].children.length, 0);
    clearToasts();
    context.mock.timers.tick(30000);
    assert.equal(region.children.length, 0);
});

test('server validation stays in the task form without a duplicate error notification', async (context) => {
    const { workspace, elements } = await workspaceFixture(context, (url, options) => {
        if (options.method === 'POST') {
            return new Response(JSON.stringify({ errors: { title: ['Choose a shorter title.'] } }), { status: 422 });
        }
        return [];
    });
    await workspace.openProject(project('alpha', 'Validation project'));
    workspace.reconcileProjects([project('alpha', 'Validation project')]);
    workspace.openCalendarTaskForm('2026-12-18');
    elements.get('task-title').value = 'My draft';

    await elements.get('task-form').listeners.get('submit')[0]({ preventDefault() {} });

    assert.equal(elements.get('task-form-message').textContent, 'Choose a shorter title.');
    assert.equal(elements.get('task-form-dialog').open, true);
    assert.equal(elements.get('toast-region').children.length, 0);
});

test('notifications follow the open dialog and return to the page when it closes', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => []);
    const { createToastNotifications } = await server.ssrLoadModule('/resources/js/features/toastNotifications.js');
    const previousObserver = globalThis.MutationObserver;
    let dialogChanged;
    globalThis.MutationObserver = class {
        constructor(callback) { dialogChanged = callback; }
        observe() {}
        disconnect() {}
    };
    context.after(() => { globalThis.MutationObserver = previousObserver; });
    const dialog = elements.get('task-form-dialog');
    document.querySelectorAll = () => dialog.open ? [dialog] : [];
    const region = elements.get('toast-region');
    let popoverVisible = false;
    region.showPopover = () => { popoverVisible = true; };
    region.hidePopover = () => { popoverVisible = false; };
    const notifications = createToastNotifications(region);
    context.after(() => notifications.destroy());
    notifications.show('Please try again.', { type: 'error' });

    dialog.showModal();
    dialogChanged();
    assert.equal(region.parentElement, dialog);
    assert.equal(popoverVisible, true);
    dialog.close();
    dialogChanged();

    assert.equal(region.parentElement, document.body);
    assert.equal(popoverVisible, true);
    assert.match(region.textContent, /Please try again/);
});

test('creating a project confirms the saved result even when its list cannot refresh', async (context) => {
    const { server, elements } = await workspaceFixture(context, (url, options) => {
        if (options.method === 'POST') { return { id: 'alpha' }; }
        return new Response(JSON.stringify({ message: 'Projects could not refresh.' }), { status: 503 });
    });
    const { initializeProjectWorkspace } = await server.ssrLoadModule('/resources/js/features/projectWorkspace.js');
    const projects = initializeProjectWorkspace({ onOpenProject() {} });
    projects.setUser({ id: 'student' });
    elements.get('create-project-toggle').listeners.get('click')[0]();
    elements.get('project-name').value = 'New project';

    await elements.get('create-project-form').listeners.get('submit')[0]({ preventDefault() {} });

    assert.match(elements.get('toast-region').textContent, /Project created\./);
    assert.equal(elements.get('create-project-dialog').open, false);
    assert.equal(elements.get('dashboard-message').textContent, 'Projects could not refresh.');
});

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

test('calendar dates open task creation with the exact local date including adjacent months', async (context) => {
    const { workspace, elements, showView } = await navigationFixture(context, () => []);
    workspace.reconcileProjects([project('alpha', 'Calendar project')]);
    await showView('calendar');
    const cells = elements.get('workspace-calendar-grid').children.slice(7);

    for (const cell of [cells[0], cells[15], cells.at(-1)]) {
        cell.children[0].listeners.get('click')[0]();

        assert.equal(elements.get('task-form-dialog').open, true);
        assert.equal(elements.get('task-due-date').value, cell.dataset.date);
        assert.equal(elements.get('task-project').value, 'alpha');
        assert.equal(elements.get('workspace-calendar-view').hidden, false);
        assert.equal(elements.get('assignee-options').children[0].children[0].checked, true);
        elements.get('cancel-task-form').listeners.get('click')[0]();
    }
});

test('busy calendar dates retain every clickable task and background clicks create a task', async (context) => {
    const dueDate = new Date().toLocaleDateString('en-CA');
    const tasks = Array.from({ length: 12 }, (_, index) => ({
        ...taskFor('alpha', `Scheduled task ${index + 1}`), id: `task-${index + 1}`, due_date: dueDate,
    }));
    const openedTasks = [];
    const createdDates = [];
    const { elements, showView } = await navigationFixture(context, () => tasks, {
        onOpenTask: async (...args) => { openedTasks.push(args); return true; },
        onCreateTask: (date) => createdDates.push(date),
    });
    await showView('calendar');
    const cell = elements.get('workspace-calendar-grid').children.find((day) => day.dataset.date === dueDate);
    const taskList = cell.children[1];
    const lastTask = taskList.children.at(-1);

    assert.equal(taskList.children.length, 12);
    cell.listeners.get('click')[0]({ target: lastTask });
    lastTask.listeners.get('click')[0]();
    await new Promise(setImmediate);

    assert.deepEqual(openedTasks, [['alpha', 'task-12']]);
    assert.deepEqual(createdDates, []);
    cell.listeners.get('click')[0]({ target: cell });
    cell.listeners.get('click')[0]({ target: taskList });
    assert.deepEqual(createdDates, [dueDate]);
});

test('saving a calendar task refreshes its date immediately without changing the displayed month', async (context) => {
    let savedTask;
    const { workspace, elements, showView } = await navigationFixture(context, (url, options) => {
        if (options.method === 'POST') {
            const body = JSON.parse(options.body);
            savedTask = { ...taskFor('alpha', body.title), due_date: body.due_date };
            return savedTask.id;
        }
        return savedTask ? [savedTask] : [];
    });
    workspace.reconcileProjects([project('alpha', 'Calendar project')]);
    await showView('calendar');
    elements.get('calendar-next').listeners.get('click')[0]();
    const month = elements.get('calendar-month-label').textContent;
    const cell = elements.get('workspace-calendar-grid').children[20];
    cell.children[0].listeners.get('click')[0]();
    elements.get('task-title').value = 'New scheduled task';

    await elements.get('task-form').listeners.get('submit')[0]({ preventDefault() {} });

    const updatedCell = elements.get('workspace-calendar-grid').children.find((day) => day.dataset.date === cell.dataset.date);
    assert.match(updatedCell.textContent, /New scheduled task/);
    assert.equal(elements.get('calendar-month-label').textContent, month);
    assert.equal(elements.get('workspace-calendar-view').hidden, false);
    assert.equal(elements.get('task-form-dialog').open, false);
    assert.match(elements.get('toast-region').textContent, /Task created\./);
});

test('calendar creation uses the chosen project and date and clears assignees from another project', async (context) => {
    const writes = [];
    const { workspace, elements, showView } = await navigationFixture(context, (url, options) => {
        if (options.method === 'POST') { writes.push({ url, body: JSON.parse(options.body) }); return 'new-task'; }
        return [];
    });
    const beta = project('beta', 'Second project');
    beta.project_members.push({ user_id: 'teammate', profiles: { full_name: 'Teammate' } });
    workspace.reconcileProjects([project('alpha', 'First project'), beta]);
    await showView('calendar');
    const cell = elements.get('workspace-calendar-grid').children[20];
    cell.children[0].listeners.get('click')[0]();
    const projectInput = elements.get('task-project');
    elements.get('task-title').value = 'Calendar assignment';
    await elements.get('task-form').listeners.get('submit')[0]({ preventDefault() {} });
    assert.equal(writes.length, 0);
    assert.equal(elements.get('task-form-message').textContent, 'Choose a project before saving.');
    projectInput.value = 'beta';
    projectInput.listeners.get('change')[0]();
    elements.get('assignee-options').children[1].children[0].checked = true;
    projectInput.value = 'alpha';
    projectInput.listeners.get('change')[0]();
    const assignees = elements.get('assignee-options');
    assignees.querySelectorAll = () => assignees.children.map((label) => label.children[0]).filter((input) => input.checked);

    await elements.get('task-form').listeners.get('submit')[0]({ preventDefault() {} });

    assert.deepEqual(writes, [{ url: '/api/v1/projects/alpha/tasks', body: {
        title: 'Calendar assignment', description: '', due_date: cell.dataset.date, status: 'not_started', assignee_ids: ['student'],
    } }]);
    assert.equal(elements.get('task-form-dialog').open, false);
    assert.equal(elements.get('workspace-calendar-view').hidden, false);
});

test('calendar creation explains missing projects and cannot reuse a signed-out account', async (context) => {
    const { workspace, elements, showView } = await navigationFixture(context, () => []);
    await showView('calendar');
    workspace.openCalendarTaskForm('2026-12-15');
    assert.equal(elements.get('save-task-button').disabled, true);
    assert.equal(elements.get('task-form-message').textContent, 'Create or join a project before adding a task.');
    workspace.reconcileProjects([project('alpha', 'Private project')]);
    workspace.openCalendarTaskForm('2026-12-15');
    assert.equal(elements.get('save-task-button').disabled, false);
    workspace.reconcileProjects([]);
    assert.equal(elements.get('task-form-dialog').open, false);
    workspace.setUser(null);

    workspace.openCalendarTaskForm('2026-12-16');

    assert.equal(elements.get('task-form-dialog').open, false);
});

test('failed calendar task creation preserves the date and draft for retry', async (context) => {
    const { workspace, elements, showView } = await navigationFixture(context, (url, options) => {
        if (options.method === 'POST') { return new Response(JSON.stringify({ message: 'Please try again' }), { status: 503 }); }
        return [];
    });
    workspace.reconcileProjects([project('alpha', 'Calendar project')]);
    await showView('calendar');
    workspace.openCalendarTaskForm('2026-12-18');
    elements.get('task-title').value = 'Keep my draft';

    await elements.get('task-form').listeners.get('submit')[0]({ preventDefault() {} });

    assert.equal(elements.get('task-form-dialog').open, true);
    assert.equal(elements.get('task-title').value, 'Keep my draft');
    assert.equal(elements.get('task-due-date').value, '2026-12-18');
    assert.equal(elements.get('task-form-message').textContent, 'Please try again');
    assert.match(elements.get('toast-region').textContent, /Please try again/);
    assert.equal(elements.get('save-task-button').disabled, false);
});

test('members and task assignees show roster photos with names and initials for missing photos', async (context) => {
    const { workspace, elements } = await workspaceFixture(context, () => [taskFor('alpha', 'Assigned report')]);
    const team = project('alpha', 'Avatar project');
    team.project_members[0].profiles = { full_name: 'Ada Lovelace', avatar_url: 'https://supabase.example/avatar?token=photo' };
    team.project_members.push({ user_id: 'teammate', role: 'member', profiles: { full_name: 'Linus Torvalds' } });

    await workspace.openProject(team);

    const members = elements.get('manage-members-list').children;
    const firstIdentity = members[0].children[0].children[0];
    assert.equal(firstIdentity.children[0].children[0].src, 'https://supabase.example/avatar?token=photo');
    assert.match(firstIdentity.textContent, /Ada Lovelace/);
    assert.equal(members[1].children[0].children[0].children[0].textContent, 'LT');
    const taskIdentity = elements.get('manage-tasks-table-body').children[0].children[1].children[0].children[0];
    assert.equal(taskIdentity.children[0].children[0].src, 'https://supabase.example/avatar?token=photo');
    assert.match(taskIdentity.textContent, /Ada Lovelace/);
    const options = elements.get('assignee-options').children;
    assert.equal(options[0].children[1].children[0].src, 'https://supabase.example/avatar?token=photo');
    assert.equal(options[1].children[1].textContent, 'LT');

    team.project_members[0].profiles.avatar_url = 'https://supabase.example/avatar?token=updated';
    workspace.reconcileProjects([team]);
    const refreshed = elements.get('manage-tasks-table-body').children[0].children[1].children[0].children[0];
    assert.equal(refreshed.children[0].children[0].src, 'https://supabase.example/avatar?token=updated');
});

test('members can open a read-only project overview and navigate back to tasks and activity', async (context) => {
    const requests = [];
    const { workspace, elements } = await workspaceFixture(context, (url) => {
        requests.push(url);
        return [];
    });
    const team = project('alpha', 'Member project');
    team.project_members = [
        { user_id: 'leader', role: 'leader', profiles: { full_name: 'Ada Lovelace' } },
        { user_id: 'student', role: 'member', profiles: { full_name: 'Student' } },
        { user_id: 'teammate', role: 'member', profiles: { full_name: 'Linus Torvalds' } },
    ];
    await workspace.openProject(team);

    assert.equal(elements.get('project-manage-tab').hidden, true);
    assert.equal(elements.get('project-overview-tab').hidden, false);
    await elements.get('project-overview-tab').listeners.get('click')[0]();

    assert.equal(elements.get('project-overview-view').hidden, false);
    assert.equal(elements.get('project-overview-tab').attributes.get('aria-selected'), 'true');
    assert.equal(elements.get('project-tasks-view').hidden, true);
    assert.equal(elements.get('project-activity-view').hidden, true);
    assert.equal(elements.get('project-manage-view').hidden, true);
    assert.equal(elements.get('overview-project-name').textContent, 'Member project');
    assert.equal(elements.get('overview-project-course').textContent, 'Not set');
    assert.equal(elements.get('overview-project-deadline').textContent, 'No deadline');
    assert.equal(elements.get('overview-member-count').textContent, '3 members');
    const members = elements.get('overview-members-list').children;
    assert.deepEqual(members.map((member) => member.textContent), [
        'ALAda LovelaceLeader', 'SStudentMember', 'LTLinus TorvaldsMember',
    ]);
    assert.ok(members.every((member) => member.children.length === 1));
    assert.ok(elements.get('manage-members-list').children.every((member) => member.children.length === 1));
    assert.deepEqual(requests, ['/api/v1/projects/alpha/tasks']);

    await elements.get('project-activity-tab').listeners.get('click')[0]();
    assert.equal(elements.get('project-overview-view').hidden, true);
    assert.equal(elements.get('project-overview-tab').attributes.get('aria-selected'), 'false');
    assert.equal(elements.get('project-activity-view').hidden, false);
    await elements.get('project-tasks-tab').listeners.get('click')[0]();
    assert.equal(elements.get('project-tasks-view').hidden, false);
    await elements.get('project-manage-tab').listeners.get('click')[0]();
    assert.equal(elements.get('project-manage-view').hidden, true);
    elements.get('edit-project-button').listeners.get('click')[0]();
    assert.equal(elements.get('project-edit-dialog').open, false);
});

test('leaders keep project management controls while member overview stays hidden', async (context) => {
    const { workspace, elements } = await workspaceFixture(context, () => []);
    const team = project('alpha', 'Leader project');
    team.project_members.push({ user_id: 'teammate', role: 'member', profiles: { full_name: 'Teammate' } });
    await workspace.openProject(team);
    await elements.get('project-manage-tab').listeners.get('click')[0]();

    assert.equal(elements.get('project-manage-tab').hidden, false);
    assert.equal(elements.get('project-overview-tab').hidden, true);
    assert.equal(elements.get('project-manage-view').hidden, false);
    assert.equal(elements.get('project-manage-tab').attributes.get('aria-selected'), 'true');
    assert.equal(elements.get('project-overview-view').hidden, true);
    const removeButton = elements.get('manage-members-list').children[1].children[1];
    assert.equal(removeButton.textContent, 'Remove');
    removeButton.listeners.get('click')[0]();
    assert.equal(elements.get('member-remove-dialog').open, true);
    elements.get('edit-project-button').listeners.get('click')[0]();
    assert.equal(elements.get('project-edit-dialog').open, true);
});

test('project overview follows refreshed details and role changes and closes when access is removed', async (context) => {
    const { workspace, elements } = await workspaceFixture(context, () => []);
    const team = project('alpha', 'Original title');
    team.project_members.push({ user_id: 'teammate', role: 'member', profiles: { full_name: 'Teammate' } });
    await workspace.openProject(team);
    await elements.get('project-manage-tab').listeners.get('click')[0]();
    elements.get('edit-project-button').listeners.get('click')[0]();
    elements.get('manage-members-list').children[1].children[1].listeners.get('click')[0]();
    const updated = {
        ...team, name: 'Updated title', course_code: 'CCC181', final_deadline: '2027-01-15',
        project_members: [{ ...team.project_members[0], role: 'member' }],
    };

    workspace.reconcileProjects([updated]);

    assert.equal(elements.get('project-manage-tab').hidden, true);
    assert.equal(elements.get('project-overview-tab').hidden, false);
    assert.equal(elements.get('project-manage-view').hidden, true);
    assert.equal(elements.get('project-overview-view').hidden, false);
    assert.equal(elements.get('project-edit-dialog').open, false);
    assert.equal(elements.get('member-remove-dialog').open, false);
    assert.equal(elements.get('overview-project-name').textContent, 'Updated title');
    assert.equal(elements.get('overview-project-course').textContent, 'CCC181');
    assert.match(elements.get('overview-project-deadline').textContent, /2027/);
    assert.equal(elements.get('overview-member-count').textContent, '1 member');
    assert.equal(elements.get('overview-members-list').children.length, 1);

    workspace.reconcileProjects([team]);
    assert.equal(elements.get('project-manage-tab').hidden, false);
    assert.equal(elements.get('project-overview-tab').hidden, true);
    assert.equal(elements.get('project-manage-view').hidden, false);
    assert.equal(elements.get('project-overview-view').hidden, true);
    workspace.reconcileProjects([updated]);
    workspace.reconcileProjects([]);
    assert.equal(elements.get('project-detail-panel').hidden, true);
    assert.equal(elements.get('project-overview-tab').hidden, true);
    assert.equal(elements.get('project-overview-view').hidden, true);
    assert.equal(elements.get('overview-members-list').children.length, 0);
});

test('broken avatars show initials and an older failed photo cannot erase a new photo', async (context) => {
    const { server } = await workspaceFixture(context, () => []);
    const { renderAvatar, createProfileIdentity } = await server.ssrLoadModule('/resources/js/utils/avatar.js');
    const target = new Element();
    renderAvatar(target, 'Ada Lovelace', 'https://supabase.example/old-photo');
    const oldPhoto = target.children[0];
    renderAvatar(target, 'Grace Hopper', 'https://supabase.example/new-photo');
    const newPhoto = target.children[0];

    oldPhoto.listeners.get('error')[0]();
    assert.equal(target.children[0], newPhoto);
    newPhoto.listeners.get('error')[0]();
    assert.equal(target.textContent, 'GH');
    assert.equal(target.children.length, 0);
    const identity = createProfileIdentity([{ full_name: '<img src=x onerror=alert(1)>' }]);
    assert.equal(identity.children[1].ownText, '<img src=x onerror=alert(1)>');
    assert.equal(identity.children[1].children.length, 0);
    assert.equal(createProfileIdentity(null).children[0].textContent, 'TM');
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

test('tasks with submissions offer deletion through the confirmation dialog', async (context) => {
    const task = { ...taskFor('alpha', 'Submitted report'), task_submissions: [{ id: 'submission' }] };
    const requests = [];
    const { workspace, elements } = await workspaceFixture(context, (url, options) => {
        requests.push({ url, method: options.method });
        return url.endsWith('/tasks') ? [task] : [];
    });
    const descendants = (element) => [element, ...element.children.flatMap(descendants)];

    await workspace.openProject(project('alpha', 'Capstone'));
    const deleteButtons = ['task-board', 'tasks-table-body', 'manage-tasks-table-body'].flatMap((id) => {
        return descendants(elements.get(id)).filter((element) => element.className === 'delete-task-button');
    });

    assert.equal(deleteButtons.length, 3);
    for (const button of deleteButtons) {
        assert.equal(button.textContent, 'Delete task');
        assert.notEqual(button.disabled, true);
    }
    deleteButtons[0].listeners.get('click')[0]();
    assert.equal(elements.get('task-delete-dialog').open, true);
    assert.equal(elements.get('task-delete-title').textContent, task.title);
    assert.equal(elements.get('confirm-task-delete').disabled, true);
    elements.get('task-delete-confirmation').value = 'DELETE';
    elements.get('task-delete-confirmation').listeners.get('input')[0]();
    assert.equal(elements.get('confirm-task-delete').disabled, false);
    elements.get('cancel-task-delete').listeners.get('click')[0]();
    assert.equal(elements.get('task-delete-dialog').open, false);
    assert.equal(requests.some(({ method }) => method === 'DELETE'), false);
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

test('a project notification updates the board immediately while a slow project-list request is pending', async (context) => {
    let taskTitle = 'Original live task';
    let projectName = 'Original project';
    let finishReload;
    const reloaded = new Promise((resolve) => { finishReload = resolve; });
    let finishInitialLoad;
    const initiallyLoaded = new Promise((resolve) => { finishInitialLoad = resolve; });
    let finishProjectList;
    const pendingProjects = new Promise((resolve) => { finishProjectList = resolve; });
    let taskReads = 0;
    const { server, elements } = await workspaceFixture(context, (url) => {
        if (url === '/api/v1/workspace') {
            return { user: { id: 'student' }, projects: [project('alpha', projectName)] };
        }
        if (url === '/api/v1/projects') { return pendingProjects; }
        assert.equal(url, '/api/v1/projects/alpha/tasks');
        taskReads += 1;
        if (taskReads === 1) { finishInitialLoad(); }
        if (taskReads === 2) { finishReload(); }
        return [taskFor('alpha', taskTitle)];
    });
    const { supabase } = await server.ssrLoadModule('/resources/js/supabase.js');
    const channels = [];
    let finishBootstrap;
    const bootstrapped = new Promise((resolve) => { finishBootstrap = resolve; });
    supabase.realtime.setAuth = async () => {};
    supabase.auth.signOut = async () => ({ error: null });
    supabase.channel = (topic, options) => {
        assert.equal(options.config.private, true);
        const channel = {
            topic,
            on(type, filter, receive) { this.receive = receive; return this; },
            subscribe(status) { this.status = status; return this; },
        };
        channels.push(channel);
        if (channels.length === 2) { finishBootstrap(); }
        return channel;
    };
    supabase.removeChannel = async (channel) => { channel.status('CLOSED'); };
    await server.ssrLoadModule('/resources/js/app.js');
    await bootstrapped;
    await elements.get('projects-list').children[0].children[0].listeners.get('click')[0]();
    await initiallyLoaded;
    await new Promise(setImmediate);
    assert.match(elements.get('task-board').textContent, /Original live task/);
    context.mock.timers.enable({ apis: ['setTimeout'] });
    taskTitle = 'Changed on the leader’s device';
    projectName = 'Renamed by the leader';

    channels.find(({ topic }) => topic === 'craft:project:alpha').receive({ payload: { project_id: 'alpha' } });
    context.mock.timers.tick(0);
    await new Promise(setImmediate);

    assert.match(elements.get('task-board').textContent, /Changed on the leader’s device/);
    assert.equal(elements.get('selected-project-title').textContent, 'Original project');
    finishProjectList([project('alpha', projectName)]);
    await reloaded;
    await new Promise(setImmediate);
    assert.equal(elements.get('selected-project-title').textContent, 'Renamed by the leader');
    assert.equal(elements.get('project-detail-panel').hidden, false);
    await elements.get('sign-out-button').listeners.get('click')[0]();
});

test('remote changes update My tasks without navigating away', async (context) => {
    let title = 'Original assignment';
    const { navigation, elements, showView, server } = await navigationFixture(context, () => [taskFor('alpha', title)]);
    await showView('tasks');
    const { invalidateWorkspace } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    title = 'Live assignment';

    invalidateWorkspace();
    await navigation.refresh();

    assert.match(elements.get('workspace-task-list').textContent, /Live assignment/);
    assert.equal(elements.get('workspace-tasks-view').hidden, false);
});

test('fresh project lists notify realtime membership and selected project consumers', async (context) => {
    const observed = [];
    const { server } = await workspaceFixture(context, () => [project('beta', 'Joined project')]);
    const { initializeProjectWorkspace } = await server.ssrLoadModule('/resources/js/features/projectWorkspace.js');
    const projects = initializeProjectWorkspace({ onOpenProject() {}, onProjectsLoaded: (items) => observed.push(items.map(({ id }) => id)) });
    projects.setUser({ id: 'student' });

    projects.setProjects([project('alpha', 'Initial project')]);
    await projects.loadProjects();

    assert.deepEqual(observed, [['alpha'], ['beta']]);
});

test('a remote calendar refresh preserves the selected month', async (context) => {
    let title = 'Old calendar task';
    const today = new Date();
    const dueDate = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-14`;
    const { navigation, elements, showView, server } = await navigationFixture(context, () => [{ ...taskFor('alpha', title), due_date: dueDate }]);
    await showView('calendar');
    const month = elements.get('calendar-month-label').textContent;
    const { invalidateWorkspace } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    title = 'Live calendar task';

    invalidateWorkspace();
    await navigation.refresh();

    assert.match(elements.get('workspace-calendar-grid').textContent, /Live calendar task/);
    assert.equal(elements.get('calendar-month-label').textContent, month);
    assert.equal(elements.get('workspace-calendar-view').hidden, false);
});

test('a failed background activity refresh requests a retry while retaining the existing activity', async (context) => {
    let failActivity = false;
    const { workspace, elements, server } = await workspaceFixture(context, (url) => {
        if (!url.endsWith('/activity')) { return []; }
        if (failActivity) { throw new Error('Activity temporarily unavailable'); }
        return projectActivityFor('Existing activity');
    });
    await workspace.openProject(project('alpha', 'Capstone'));
    await elements.get('project-activity-tab').listeners.get('click')[0]();
    const { invalidateWorkspace } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    failActivity = true;

    invalidateWorkspace();
    const refreshed = await workspace.refresh();

    assert.equal(refreshed, false);
    assert.match(elements.get('activity-list').textContent, /Existing activity/);
});

test('remote changes refresh the board while preserving an unsent submission and edit form', async (context) => {
    let title = 'Original task';
    const { workspace, elements, server } = await workspaceFixture(context, () => [taskFor('alpha', title)]);
    await workspace.openProject(project('alpha', 'Capstone'));
    workspace.openTask('task-alpha');
    const details = elements.get('task-details-content');
    const originalDetails = details.children[0];
    const unsentInput = { type: 'text', value: 'Unsent submission title' };
    details.querySelectorAll = () => [unsentInput];
    elements.get('task-title').value = 'My unsaved edit';
    elements.get('task-form-dialog').open = true;
    const { invalidateWorkspace } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    title = 'Changed by another member';

    invalidateWorkspace();
    await workspace.refresh();

    assert.match(elements.get('task-board').textContent, /Changed by another member/);
    assert.equal(details.children[0], originalDetails);
    assert.equal(unsentInput.value, 'Unsent submission title');
    assert.equal(elements.get('task-title').value, 'My unsaved edit');
    assert.equal(elements.get('task-form-dialog').open, true);

    unsentInput.value = '';
    details.listeners.get('focusout')[0]();
    await Promise.resolve();
    assert.match(details.textContent, /Changed by another member/);
});

test('removing project access closes its dialogs and discards cached project data', async (context) => {
    const { workspace, elements } = await workspaceFixture(context, () => [taskFor('alpha', 'Private task')]);
    await workspace.openProject(project('alpha', 'Capstone'));
    workspace.openTask('task-alpha');
    elements.get('task-form-dialog').open = true;

    workspace.reconcileProjects([]);

    assert.equal(elements.get('project-detail-panel').hidden, true);
    assert.equal(elements.get('task-details-dialog').open, false);
    assert.equal(elements.get('task-form-dialog').open, false);
    assert.equal(elements.get('task-board').textContent, '');
});

test('project metadata refresh preserves unsaved project edits', async (context) => {
    const { workspace, elements } = await workspaceFixture(context, () => []);
    await workspace.openProject(project('alpha', 'Old title'));
    elements.get('project-edit-dialog').open = true;
    elements.get('edit-project-name').value = 'My unsaved project title';

    workspace.reconcileProjects([{ ...project('alpha', 'New title'), course_code: 'CCC181' }]);

    assert.equal(elements.get('selected-project-title').textContent, 'New title');
    assert.equal(elements.get('project-edit-dialog').open, true);
    assert.equal(elements.get('edit-project-name').value, 'My unsaved project title');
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

test('a new Google user must enter first name and surname before entering the workspace', async (context) => {
    let completed = false;
    const requests = [];
    const { server, elements } = await workspaceFixture(context, (url, options) => {
        requests.push(url);
        if (url === '/api/v1/profile') {
            assert.deepEqual(JSON.parse(options.body), { first_name: 'Ana María', last_name: 'Dela Cruz', program: null });
            completed = true;
            return { full_name: 'Ana María Dela Cruz', profile_completed_at: '2026-12-07T00:00:00Z' };
        }
        assert.equal(url, '/api/v1/workspace');
        return { user: { id: 'student', email: 'ana@example.test' }, projects: [], account: { profile: { profile_completed_at: completed ? '2026-12-07T00:00:00Z' : null }, stats: {} } };
    });
    let showSetup;
    const setupShown = new Promise((resolve) => { showSetup = resolve; });
    elements.get('setup-first-name').focus = showSetup;
    const entered = [];
    const { initializeAuthentication } = await server.ssrLoadModule('/resources/js/features/authentication.js');
    initializeAuthentication({ onAuthenticated: (user) => entered.push(user.id), onSignedOut() {} });
    await setupShown;

    assert.equal(elements.get('profile-setup-panel').hidden, false);
    assert.equal(elements.get('auth-options').hidden, true);
    assert.equal(elements.get('dashboard-panel').hidden, true);
    assert.deepEqual(entered, []);
    const submit = elements.get('profile-setup-form').listeners.get('submit')[0];
    await submit({ preventDefault() {} });
    assert.equal(elements.get('profile-setup-message').textContent, 'Enter your first name and surname.');
    assert.deepEqual(requests, ['/api/v1/workspace']);

    elements.get('setup-first-name').value = ' Ana María ';
    elements.get('setup-last-name').value = ' Dela Cruz ';
    await submit({ preventDefault() {} });

    assert.deepEqual(entered, ['student']);
    assert.equal(elements.get('profile-setup-panel').hidden, true);
    assert.equal(elements.get('dashboard-panel').hidden, false);
});

test('existing completed profiles enter the workspace without splitting their existing full name', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => ({
        user: { id: 'student' }, projects: [], account: { profile: { full_name: 'Student With Several Names', first_name: null, last_name: null, profile_completed_at: '2026-12-07T00:00:00Z' } },
    }));
    const { initializeAuthentication } = await server.ssrLoadModule('/resources/js/features/authentication.js');
    await new Promise((resolve) => initializeAuthentication({ onAuthenticated: resolve, onSignedOut() {} }));

    assert.equal(elements.get('profile-setup-panel').hidden, true);
    assert.equal(elements.get('dashboard-panel').hidden, false);
});

test('account options show profile contributions and save first name, surname, and program', async (context) => {
    const initialProfile = { full_name: 'Ana Dela Cruz', first_name: 'Ana', last_name: 'Dela Cruz', program: 'BS Computer Science', avatar_url: null };
    let changed = 0;
    const { server, elements } = await workspaceFixture(context, (url, options) => {
        assert.equal(url, '/api/v1/profile');
        if (options.method === 'PATCH') {
            assert.deepEqual(JSON.parse(options.body), { first_name: 'Ana María', last_name: 'Dela Cruz', program: 'BS Information Technology' });
            return { ...initialProfile, full_name: 'Ana María Dela Cruz', first_name: 'Ana María', program: 'BS Information Technology' };
        }
        return { profile: initialProfile, stats: { projects: 2, tasks_assigned: 5, tasks_completed: 3, files_submitted: 4 } };
    });
    const { initializeAccountOptions } = await server.ssrLoadModule('/resources/js/features/accountOptions.js');
    const accounts = initializeAccountOptions({ onProfileChanged: () => { changed += 1; } });
    accounts.setAccount({ id: 'student', email: 'ana@example.test' }, { profile: initialProfile });

    await elements.get('view-profile-button').listeners.get('click')[0]();
    assert.equal(elements.get('profile-dialog').open, true);
    assert.equal(elements.get('profile-file-count').textContent, '4');
    assert.equal(elements.get('profile-email').textContent, 'ana@example.test');
    elements.get('edit-profile-button').listeners.get('click')[0]();
    assert.equal(elements.get('profile-first-name').value, 'Ana');
    elements.get('profile-first-name').value = 'Ana María';
    elements.get('profile-college-program').value = 'BS Information Technology';
    await elements.get('profile-edit-form').listeners.get('submit')[0]({ preventDefault() {} });

    assert.equal(elements.get('account-name').textContent, 'Ana María Dela Cruz');
    assert.equal(elements.get('profile-edit-dialog').open, false);
    assert.equal(changed, 1);
});

test('switching accounts opens Googles chooser and logout only signs out the current browser session', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => assert.fail('Account switching uses Google authentication'));
    const { supabase } = await server.ssrLoadModule('/resources/js/supabase.js');
    let oauthOptions;
    let logoutOptions;
    supabase.auth.signInWithOAuth = async (options) => { oauthOptions = options; return { error: null }; };
    supabase.auth.signOut = async (options) => { logoutOptions = options; return { error: null }; };
    const { initializeAccountOptions } = await server.ssrLoadModule('/resources/js/features/accountOptions.js');
    initializeAccountOptions().setAccount({ id: 'student', email: 'ana@example.test' });

    await elements.get('switch-account-button').listeners.get('click')[0]();
    const { signOut } = await server.ssrLoadModule('/resources/js/services/authService.js');
    await signOut();

    assert.deepEqual(oauthOptions, { provider: 'google', options: { redirectTo: 'http://localhost', queryParams: { prompt: 'select_account' } } });
    assert.deepEqual(logoutOptions, { scope: 'local' });
});

test('a profile response arriving after logout cannot repopulate another accounts menu', async (context) => {
    let finishProfile;
    let markStarted;
    const pending = new Promise((resolve) => { finishProfile = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    const { server, elements } = await workspaceFixture(context, () => { markStarted(); return pending; });
    const { initializeAccountOptions } = await server.ssrLoadModule('/resources/js/features/accountOptions.js');
    const accounts = initializeAccountOptions();
    accounts.setAccount({ id: 'student', email: 'ana@example.test' });
    const loading = elements.get('view-profile-button').listeners.get('click')[0]();
    await started;

    accounts.clear();
    finishProfile({ profile: { full_name: 'Previous Account Name' }, stats: {} });
    await loading;

    assert.equal(elements.get('account-name').textContent, 'Student');
    assert.equal(elements.get('account-menu-email').textContent, '');
    assert.equal(elements.get('profile-dialog').open, false);
});

test('profile photos use multipart uploads with browser-generated boundaries', async (context) => {
    const { server } = await workspaceFixture(context, (url, options) => {
        assert.equal(url, '/api/v1/profile/avatar');
        assert.equal(new Headers(options.headers).has('Content-Type'), false);
        assert.ok(options.body instanceof FormData);
        assert.equal(options.body.get('avatar').type, 'image/png');
        return { avatar_path: 'student/avatar' };
    });
    const { uploadProfileAvatar } = await server.ssrLoadModule('/resources/js/services/profileService.js');

    const result = await uploadProfileAvatar(new Blob(['test image'], { type: 'image/png' }));

    assert.equal(result.avatar_path, 'student/avatar');
});

test('photo upload HTML errors show a readable message and preserve the HTTP status', async (context) => {
    const { server } = await workspaceFixture(context, () => new Response(
        '<br /><b>Warning</b>: PHP Request Startup: File upload error',
        { status: 422, headers: { 'Content-Type': 'text/html' } },
    ));
    const { uploadProfileAvatar } = await server.ssrLoadModule('/resources/js/services/profileService.js');

    await assert.rejects(uploadProfileAvatar(new Blob(['test image'], { type: 'image/png' })), {
        message: 'The server could not process the photo upload. Please try again.',
        status: 422,
    });
});

test('unreadable API responses do not count as successful workspace changes', async (context) => {
    const { server } = await workspaceFixture(context, () => new Response('<html>Server error</html>'));
    const { apiRequest, getWorkspaceVersion } = await server.ssrLoadModule('/resources/js/services/apiClient.js');
    const version = getWorkspaceVersion();

    const { data, error } = await apiRequest('/profile', { method: 'PATCH', body: { first_name: 'Ana', last_name: 'Cruz' } });

    assert.equal(data, null);
    assert.equal(error.message, 'The server returned an unreadable response. Please try again.');
    assert.equal(getWorkspaceVersion(), version);
});

test('account names render as text rather than executable markup', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => assert.fail('Rendering an account does not make a request'));
    const { initializeAccountOptions } = await server.ssrLoadModule('/resources/js/features/accountOptions.js');
    const fullName = '<img src=x onerror=alert(1)> Dela Cruz';

    initializeAccountOptions().setAccount({ id: 'student', email: 'ana@example.test' }, { profile: { full_name: fullName } });

    assert.equal(elements.get('account-name').textContent, fullName);
    assert.equal(elements.get('account-name').children.length, 0);
    assert.equal(elements.get('profile-full-name').textContent, fullName);
});

test('account menu arrow keys enter at the correct end and wrap between actions', async (context) => {
    const { server, elements } = await workspaceFixture(context, () => assert.fail('Keyboard navigation makes no request'));
    const { initializeAccountOptions } = await server.ssrLoadModule('/resources/js/features/accountOptions.js');
    initializeAccountOptions();
    const actions = ['view-profile-button', 'switch-account-button', 'sign-out-button'].map((id) => elements.get(id));
    for (const action of actions) { action.focus = () => { document.activeElement = action; }; }
    elements.get('account-menu').querySelectorAll = () => actions;
    document.activeElement = elements.get('account-menu-trigger');
    const keydown = elements.get('account-menu').listeners.get('keydown')[0];

    keydown({ key: 'ArrowUp', preventDefault() {} });
    assert.equal(document.activeElement, elements.get('sign-out-button'));
    keydown({ key: 'ArrowDown', preventDefault() {} });
    assert.equal(document.activeElement, elements.get('view-profile-button'));
});

test('an older profile save cannot close a reopened editor or erase its new draft', async (context) => {
    let finishSave;
    let markStarted;
    const pendingSave = new Promise((resolve) => { finishSave = resolve; });
    const started = new Promise((resolve) => { markStarted = resolve; });
    const profile = { full_name: 'Ana Cruz', first_name: 'Ana', last_name: 'Cruz' };
    const { server, elements } = await workspaceFixture(context, (url, options) => {
        if (options.method === 'PATCH') { markStarted(); return pendingSave; }
        return { profile, stats: {} };
    });
    const { initializeAccountOptions } = await server.ssrLoadModule('/resources/js/features/accountOptions.js');
    const accounts = initializeAccountOptions();
    accounts.setAccount({ id: 'student', email: 'ana@example.test' }, { profile });
    elements.get('edit-profile-button').listeners.get('click')[0]();
    const saving = elements.get('profile-edit-form').listeners.get('submit')[0]({ preventDefault() {} });
    await started;

    elements.get('cancel-profile-edit').listeners.get('click')[0]();
    elements.get('edit-profile-button').listeners.get('click')[0]();
    elements.get('profile-first-name').value = 'Unsent new draft';
    finishSave({ ...profile, first_name: 'Previous save' });
    await saving;

    assert.equal(elements.get('profile-edit-dialog').open, true);
    assert.equal(elements.get('profile-first-name').value, 'Unsent new draft');
    assert.equal(elements.get('save-profile-button').disabled, false);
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
    assert.match(elements.get('toast-region').textContent, /Task created\./);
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
