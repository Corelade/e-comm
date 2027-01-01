import { createContext, useCallback, useContext, useEffect, useSyncExternalStore } from "react";
import { api, errorMessage } from "../../lib/api";

/*
 * Data for the store admin pages, fetched once per visit to the store and kept while you move
 * between tabs. Nothing refetches on a tab click: the refresh button reloads the page you are on,
 * and reloading the browser tab starts over with an empty cache.
 *
 * Each cache entry is keyed by its API path, so two pages asking for the same path share one request.
 */

// What the pages ask for when they first open. Opening the store loads all of these at once,
// so every tab is ready before you click it. Keep them identical to the paths the pages build:
// a path that differs only in its spelling is fetched again.
export const prefetchPaths = (store) => [
    `admin_store/${store}`,                         // store details and products (dashboard, products)
    `admin_store/${store}/reports?days=14`,         // dashboard
    `admin_store/${store}/orders?page_size=5`,      // dashboard
    `admin_store/${store}/orders?page=1&page_size=25`,
    `admin_store/${store}/refunds?page=1&page_size=25`,
    `admin_store/${store}/customers`,
    `admin_store/${store}/reports?days=30`,
    `admin_store/${store}/discounts`,
];

const pathBase = (path) => path.split('?')[0];

export function createCache() {
    const entries = new Map();   // path -> { data, error, status, loading, stale }
    const latest = new Map();    // path -> id of the newest request, so an older answer can't overwrite a newer one
    const shown = new Map();     // path -> how many mounted components on the current page use it
    const listeners = new Set();
    let requestId = 0;

    const notify = () => listeners.forEach((listener) => listener());

    const set = (path, patch) => {
        const before = entries.get(path) ?? { data: null, error: null, status: null, loading: false, stale: false };
        entries.set(path, { ...before, ...patch });
        notify();
    };

    // `force` starts a new request even if one is already on its way (after a change, or on refresh)
    const load = (path, force = false) => {
        if (!force && entries.get(path)?.loading) return;
        const id = ++requestId;
        latest.set(path, id);
        set(path, { loading: true, stale: false });
        api(path).then((result) => {
            if (latest.get(path) !== id) return;
            set(path, result.ok
                ? { data: result.data, error: null, status: result.status, loading: false }
                : { data: null, error: errorMessage(result, 'Could not load this page.'), status: result.status, loading: false });
        });
    };

    return {
        subscribe(listener) {
            listeners.add(listener);
            return () => listeners.delete(listener);
        },
        get: (path) => entries.get(path),

        /** Fetch `path` unless it is already loaded (or loading) and not marked stale. */
        ensure(path) {
            const entry = entries.get(path);
            if (!entry || (entry.stale && !entry.loading)) load(path);
        },
        reload: (path) => load(path, true),

        /** Mark every entry under `base` as out of date: each refetches the next time a page shows it. */
        invalidate(base) {
            for (const [path, entry] of entries) {
                if (pathBase(path) === base) entries.set(path, { ...entry, stale: true });
            }
        },

        /** Count `path` as part of the page on screen, for the refresh button. Returns the cleanup. */
        show(path) {
            shown.set(path, (shown.get(path) ?? 0) + 1);
            notify();
            return () => {
                const left = shown.get(path) - 1;
                if (left > 0) shown.set(path, left);
                else shown.delete(path);
                notify();
            };
        },

        /**
         * Reload everything the current page shows. Other cached variants of the same data
         * (another page of orders, another date range) are marked stale, so they don't come back
         * older than what is on screen.
         */
        refresh() {
            const paths = [...shown.keys()];
            new Set(paths.map(pathBase)).forEach((base) => this.invalidate(base));
            paths.forEach((path) => load(path, true));
        },
        refreshing: () => [...shown.keys()].some((path) => entries.get(path)?.loading),
        canRefresh: () => shown.size > 0,
    };
}

export const StoreCacheContext = createContext(null);

export function useStoreCache() {
    return useContext(StoreCacheContext);
}

/**
 * Cached GET of `path` for the store admin. Same shape as `useApiGet`: `{ data, error, loading, reload }`,
 * plus `status`. `loading` is only true until the first answer; a refresh keeps the current data on screen.
 * `refreshable: false` keeps the data out of what the refresh button reloads on this page.
 */
export function useStoreData(path, { refreshable = true } = {}) {
    const cache = useStoreCache();
    const entry = useSyncExternalStore(cache.subscribe, () => cache.get(path));

    useEffect(() => { cache.ensure(path); }, [cache, path]);
    useEffect(() => (refreshable ? cache.show(path) : undefined), [cache, path, refreshable]);

    const reload = useCallback(() => cache.reload(path), [cache, path]);
    const hasAnswer = entry && (entry.data !== null || entry.error !== null);
    const loading = !entry || (entry.loading && !hasAnswer);

    return {
        data: entry?.data ?? null,
        error: loading || entry?.loading ? null : entry?.error ?? null,
        status: entry?.status ?? null,
        loading,
        reload,
    };
}

