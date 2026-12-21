import { useCallback, useEffect, useState } from "react";

/** Authenticated JSON request to the Django API. Never throws for HTTP errors —
    check `ok`; network failures come back as `{ ok: false, status: 0 }`. */
export async function api(path, { method = 'GET', body } = {}) {
    const token = localStorage.getItem('authToken');
    try {
        const response = await fetch(`${import.meta.env.VITE_API_URL}${path}`, {
            method,
            headers: {
                'Content-Type': 'application/json',
                ...(token ? { 'Authorization': `Token ${token}` } : {}),
            },
            body: body === undefined ? undefined : JSON.stringify(body),
        });
        const data = response.status === 204 ? null : await response.json().catch(() => null);
        return { ok: response.ok, status: response.status, data };
    } catch (err) {
        console.log(err);
        return { ok: false, status: 0, data: null };
    }
}

/** Best human-readable message from a DRF error payload. */
export function errorMessage(result, fallback = 'Something went wrong.') {
    if (result.status === 0) return 'Could not reach the server. Please try again.';
    const data = result.data;
    if (!data) return fallback;
    if (data.detail) return data.detail;
    if (data.message) return data.message;
    const first = Object.values(data)[0];
    return Array.isArray(first) ? first[0] : fallback;
}

/** Load `path` on mount (and whenever it changes). `reload()` refetches. */
export function useApiGet(path) {
    const [version, setVersion] = useState(0);
    const key = `${path}#${version}`;
    // `key` records which request the stored result belongs to; anything else is still loading.
    const [state, setState] = useState({ key: null, data: null, error: null });

    useEffect(() => {
        let cancelled = false;
        api(path).then((result) => {
            if (cancelled) return;
            setState({
                key,
                data: result.ok ? result.data : null,
                error: result.ok ? null : errorMessage(result, 'Could not load this page.'),
            });
        });
        return () => { cancelled = true; };
    }, [path, key]);

    const reload = useCallback(() => setVersion((v) => v + 1), []);
    const loading = state.key !== key;
    // keep showing the previous data while a reload is in flight
    return { data: state.data, error: loading ? null : state.error, loading, reload };
}

/** `value`, but only after it has stopped changing for `delay` ms (for search boxes). */
export function useDebounced(value, delay = 300) {
    const [settled, setSettled] = useState(value);
    useEffect(() => {
        const timer = setTimeout(() => setSettled(value), delay);
        return () => clearTimeout(timer);
    }, [value, delay]);
    return settled;
}
