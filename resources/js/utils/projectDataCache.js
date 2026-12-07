import { getWorkspaceVersion } from '../services/apiClient';

const cacheLifetime = 30_000;

export const createProjectDataCache = () => {
    const entries = new Map();

    const getEntry = (projectId, section) => entries.get(`${projectId}:${section}`);

    const isFresh = (entry) => entry?.data !== undefined
        && entry.version === getWorkspaceVersion()
        && Date.now() - entry.loadedAt < cacheLifetime;

    return {
        get(projectId, section) {
            return getEntry(projectId, section)?.data;
        },
        isFresh(projectId, section) {
            return isFresh(getEntry(projectId, section));
        },
        load(projectId, section, fetchData) {
            const key = `${projectId}:${section}`;
            const entry = getEntry(projectId, section) ?? {};
            entries.set(key, entry);

            if (isFresh(entry)) {
                return Promise.resolve(entry.data);
            }

            if (entry.request) {
                return entry.request;
            }

            entry.request = (async () => {
                try {
                    while (entries.get(key) === entry) {
                        const version = getWorkspaceVersion();
                        const data = await fetchData();

                        if (entries.get(key) !== entry) {
                            return;
                        }

                        if (version !== getWorkspaceVersion()) {
                            continue;
                        }

                        entry.data = data;
                        entry.loadedAt = Date.now();
                        entry.version = version;
                        return data;
                    }
                } finally {
                    entry.request = null;
                }
            })();

            return entry.request;
        },
        clear() {
            entries.clear();
        },
    };
};
