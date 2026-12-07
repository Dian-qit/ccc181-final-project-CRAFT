import assert from 'node:assert/strict';
import test from 'node:test';
import { createServer } from 'vite';

const flushPromises = () => new Promise(setImmediate);

const fixture = async (context, onRefresh) => {
    const previousDocument = globalThis.document;
    globalThis.document = { querySelector: () => null };
    const server = await createServer({
        configFile: false, envPrefix: 'TEST_PUBLIC_', logLevel: 'error',
        server: { middlewareMode: true, watch: null, hmr: false }, appType: 'custom',
    });
    let realtime;
    context.after(async () => {
        realtime?.clear();
        await server.close();
        globalThis.document = previousDocument;
    });
    const subscriptions = [];
    const removed = [];
    const activeChannels = new Map();
    const client = {
        realtime: { setAuth: async () => {} },
        channel(topic, options) {
            if (activeChannels.has(topic)) { return activeChannels.get(topic); }
            const channel = {
                topic, options,
                on(type, filter, callback) {
                    assert.equal(type, 'broadcast');
                    assert.equal(filter.event, 'workspace_changed');
                    this.receive = callback;
                    return this;
                },
                subscribe(callback) { this.status = callback; return this; },
            };
            subscriptions.push(channel);
            activeChannels.set(topic, channel);
            return channel;
        },
        async removeChannel(channel) {
            removed.push(channel.topic);
            channel.status('CLOSED');
            activeChannels.delete(channel.topic);
        },
    };
    const { createWorkspaceRealtime } = await server.ssrLoadModule('/resources/js/features/workspaceRealtime.js');
    realtime = createWorkspaceRealtime({ client, onRefresh });
    context.mock.timers.enable({ apis: ['setTimeout'] });
    return { realtime, client, subscriptions, removed };
};

test('private project and user notifications coalesce into one workspace refresh', async (context) => {
    let refreshes = 0;
    const { realtime, subscriptions } = await fixture(context, async () => { refreshes += 1; });
    await realtime.setUser({ id: 'student' }, [{ id: 'alpha' }, { id: 'alpha' }]);

    assert.deepEqual(subscriptions.map(({ topic, options }) => [topic, options.config.private]), [
        ['craft:user:student', true], ['craft:project:alpha', true],
    ]);
    for (const channel of subscriptions) {
        channel.status('SUBSCRIBED');
        channel.receive({ payload: { project_id: 'alpha' } });
        channel.receive({ payload: { project_id: 'alpha' } });
    }
    context.mock.timers.tick(250);
    await flushPromises();

    assert.equal(refreshes, 1);
});

test('a notification during a refresh schedules another pass without overlapping requests', async (context) => {
    let finishRefresh;
    let refreshes = 0;
    const pending = new Promise((resolve) => { finishRefresh = resolve; });
    const { realtime, subscriptions } = await fixture(context, async () => {
        refreshes += 1;
        if (refreshes === 1) { await pending; }
    });
    await realtime.setUser({ id: 'student' }, [{ id: 'alpha' }]);
    subscriptions[1].receive({ payload: {} });
    context.mock.timers.tick(250);
    await flushPromises();
    subscriptions[1].receive({ payload: {} });
    context.mock.timers.tick(250);
    assert.equal(refreshes, 1);

    finishRefresh();
    await flushPromises();
    context.mock.timers.tick(250);
    await flushPromises();

    assert.equal(refreshes, 2);
});

test('membership reconciliation removes obsolete subscriptions and ignores their late events', async (context) => {
    let refreshes = 0;
    const { realtime, subscriptions, removed } = await fixture(context, async () => { refreshes += 1; });
    await realtime.setUser({ id: 'student' }, [{ id: 'alpha' }]);
    const oldProjectChannel = subscriptions[1];

    realtime.setProjects([{ id: 'beta' }]);
    oldProjectChannel.receive({ payload: {} });
    oldProjectChannel.status('SUBSCRIBED');
    context.mock.timers.tick(5000);
    await flushPromises();

    assert.deepEqual(removed, ['craft:project:alpha']);
    assert.equal(subscriptions.at(-1).topic, 'craft:project:beta');
    assert.equal(refreshes, 0);
});

test('rejoining a channel resyncs data and logout cancels queued updates', async (context) => {
    let refreshes = 0;
    const { realtime, subscriptions, removed } = await fixture(context, async () => { refreshes += 1; });
    await realtime.setUser({ id: 'student' }, [{ id: 'alpha' }]);
    subscriptions[1].status('SUBSCRIBED');
    context.mock.timers.tick(250);
    await flushPromises();
    subscriptions[1].status('SUBSCRIBED');
    context.mock.timers.tick(250);
    await flushPromises();
    assert.equal(refreshes, 2);

    subscriptions[1].receive({ payload: {} });
    realtime.clear();
    subscriptions[1].receive({ payload: {} });
    context.mock.timers.tick(30_000);
    await flushPromises();

    assert.equal(refreshes, 2);
    assert.deepEqual(removed.sort(), ['craft:project:alpha', 'craft:user:student']);
});

test('failed refreshes retry after a delay and channel errors reconnect', async (context) => {
    let refreshes = 0;
    const { realtime, subscriptions } = await fixture(context, async () => {
        refreshes += 1;
        if (refreshes === 1) { throw new Error('Temporarily offline'); }
    });
    await realtime.setUser({ id: 'student' }, []);
    subscriptions[0].receive({ payload: {} });
    context.mock.timers.tick(250);
    await flushPromises();
    context.mock.timers.tick(4999);
    await flushPromises();
    assert.equal(refreshes, 1);
    context.mock.timers.tick(1);
    await flushPromises();
    assert.equal(refreshes, 2);

    subscriptions[0].status('CHANNEL_ERROR');
    context.mock.timers.tick(3000);
    await flushPromises();
    assert.equal(subscriptions.length, 2);
    assert.equal(subscriptions[1].topic, 'craft:user:student');
});

test('logout during authentication cannot create late subscriptions', async (context) => {
    const { realtime, client, subscriptions } = await fixture(context, async () => assert.fail('No refresh after logout'));
    let finishAuth;
    client.realtime.setAuth = () => new Promise((resolve) => { finishAuth = resolve; });
    const start = realtime.setUser({ id: 'student' }, [{ id: 'alpha' }]);
    realtime.clear();
    finishAuth();
    await start;

    assert.equal(subscriptions.length, 0);
});

test('reconnection waits until the previous subscription has finished closing', async (context) => {
    const { realtime, client, subscriptions } = await fixture(context, async () => {});
    await realtime.setUser({ id: 'student' }, []);
    let finishRemoval;
    const closing = new Promise((resolve) => { finishRemoval = resolve; });
    const removeChannel = client.removeChannel;
    client.removeChannel = async (channel) => { await closing; return removeChannel(channel); };
    subscriptions[0].status('CHANNEL_ERROR');
    context.mock.timers.tick(3000);
    await flushPromises();
    assert.equal(subscriptions.length, 1);

    finishRemoval();
    await flushPromises();

    assert.equal(subscriptions.length, 2);
    assert.notEqual(subscriptions[0], subscriptions[1]);
});
