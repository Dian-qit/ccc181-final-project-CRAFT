import { getSupabaseClient } from '../services/supabaseClient';
import { invalidateWorkspace } from '../services/apiClient';

export const createWorkspaceRealtime = ({ onRefresh, client: suppliedClient } = {}) => {
    const channels = new Map();
    const removals = new Map();
    let client;
    let currentUser;
    let projectIds = new Set();
    let generation = 0;
    let ready = false;
    let refreshTimer;
    let authRetryTimer;
    let refreshRequest;
    let refreshPending = false;

    const scheduleRefresh = (delay = 0) => {
        if (!currentUser || refreshTimer || refreshRequest || document.visibilityState === 'hidden') {
            return;
        }

        const sequence = generation;
        refreshTimer = setTimeout(() => {
            refreshTimer = null;
            refreshPending = false;
            let nextDelay = 0;
            refreshRequest = Promise.resolve().then(() => {
                if (sequence === generation) {
                    return onRefresh();
                }
            }).catch(() => {
                if (sequence === generation) {
                    refreshPending = true;
                    nextDelay = 5000;
                }
            }).finally(() => {
                if (sequence !== generation) {
                    return;
                }

                refreshRequest = null;
                if (refreshPending) {
                    scheduleRefresh(nextDelay);
                }
            });
        }, delay);
    };

    const requestRefresh = () => {
        if (!currentUser) {
            return;
        }

        invalidateWorkspace();
        refreshPending = true;
        scheduleRefresh();
    };

    const removeChannel = (topic) => {
        const entry = channels.get(topic);
        if (!entry) {
            return;
        }

        channels.delete(topic);
        clearTimeout(entry.retryTimer);
        const removal = client.removeChannel(entry.channel).catch(() => {}).finally(() => {
            if (removals.get(topic) === removal) {
                removals.delete(topic);
            }
        });
        removals.set(topic, removal);
    };

    const subscribe = async (topic, retryDelay = 3000) => {
        const sequence = generation;
        if (removals.has(topic)) {
            await removals.get(topic);
        }
        if (sequence !== generation || !ready || channels.has(topic)
            || (topic !== `craft:user:${currentUser.id}` && ![...projectIds].some((id) => topic === `craft:project:${id}`))) {
            return;
        }

        const entry = { channel: client.channel(topic, { config: { private: true } }), retryTimer: null };
        channels.set(topic, entry);
        const isCurrent = () => channels.get(topic) === entry;
        entry.channel.on('broadcast', { event: 'workspace_changed' }, () => {
            if (isCurrent()) {
                requestRefresh();
            }
        }).subscribe((status) => {
            if (!isCurrent()) {
                return;
            }

            if (status === 'SUBSCRIBED') {
                retryDelay = 3000;
                clearTimeout(entry.retryTimer);
                entry.retryTimer = null;
                requestRefresh();
            } else if (['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED'].includes(status) && !entry.retryTimer) {
                requestRefresh();
                entry.retryTimer = setTimeout(() => {
                    if (isCurrent()) {
                        removeChannel(topic);
                        void subscribe(topic, Math.min(retryDelay * 2, 30_000));
                    }
                }, retryDelay);
            }
        });
    };

    const reconcileChannels = () => {
        if (!ready) {
            return;
        }

        const topics = new Set([
            `craft:user:${currentUser.id}`,
            ...[...projectIds].map((projectId) => `craft:project:${projectId}`),
        ]);
        for (const topic of channels.keys()) {
            if (!topics.has(topic)) {
                removeChannel(topic);
            }
        }
        for (const topic of topics) {
            if (!channels.has(topic)) {
                void subscribe(topic);
            }
        }
    };

    const connect = async (sequence) => {
        try {
            await client.realtime.setAuth();
            if (sequence === generation) {
                ready = true;
                reconcileChannels();
            }
        } catch {
            if (sequence === generation) {
                requestRefresh();
                authRetryTimer = setTimeout(() => void connect(sequence), 3000);
            }
        }
    };

    const onVisible = () => {
        if (document.visibilityState !== 'hidden') {
            requestRefresh();
        }
    };

    const clear = () => {
        generation += 1;
        currentUser = null;
        ready = false;
        clearTimeout(refreshTimer);
        clearTimeout(authRetryTimer);
        refreshTimer = null;
        authRetryTimer = null;
        refreshRequest = null;
        refreshPending = false;
        projectIds.clear();
        for (const topic of channels.keys()) {
            removeChannel(topic);
        }
        document.removeEventListener?.('visibilitychange', onVisible);
        globalThis.window?.removeEventListener?.('focus', onVisible);
    };

    return {
        async setUser(user, projects = []) {
            clear();
            if (!user) {
                return;
            }

            currentUser = user;
            projectIds = new Set(projects.map(({ id }) => id));
            client = suppliedClient ?? getSupabaseClient();
            document.addEventListener?.('visibilitychange', onVisible);
            globalThis.window?.addEventListener?.('focus', onVisible);
            await connect(generation);
        },
        setProjects(projects) {
            if (currentUser) {
                projectIds = new Set(projects.map(({ id }) => id));
                reconcileChannels();
            }
        },
        clear,
    };
};
