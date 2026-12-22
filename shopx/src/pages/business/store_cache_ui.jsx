import { useEffect, useState, useSyncExternalStore } from "react";
import { StoreCacheContext, createCache, prefetchPaths, useStoreCache } from "./store_cache";

/** Wrap the store admin in this, keyed by store name, so another store starts with an empty cache. */
export function StoreCacheProvider({ storeName, children }) {
    const [cache] = useState(createCache);

    useEffect(() => {
        // Page hooks run their effects before this one, so the open tab's requests go first.
        prefetchPaths(storeName).forEach((path) => cache.ensure(path));
    }, [cache, storeName]);

    return <StoreCacheContext.Provider value={cache}>{children}</StoreCacheContext.Provider>;
}

/** Header button that reloads the data on the page currently open. */
export function RefreshButton() {
    const cache = useStoreCache();
    const refreshing = useSyncExternalStore(cache.subscribe, cache.refreshing);
    const canRefresh = useSyncExternalStore(cache.subscribe, cache.canRefresh);

    if (!canRefresh) return null;

    return (
        <button
            type="button"
            onClick={() => cache.refresh()}
            disabled={refreshing}
            aria-label={refreshing ? 'Refreshing this page' : 'Refresh this page'}
            title="Refresh this page"
            className="grid size-10 cursor-pointer place-items-center rounded-xl text-ink-soft transition hover:bg-zinc-100 hover:text-ink disabled:cursor-default disabled:hover:bg-transparent"
        >
            <svg
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
                className={`size-5 ${refreshing ? 'motion-safe:animate-spin' : ''}`}
            >
                <path d="M20 12a8 8 0 1 1-2.34-5.66" />
                <path d="M20 4v4.5h-4.5" />
            </svg>
        </button>
    );
}
