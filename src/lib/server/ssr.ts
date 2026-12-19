import type { Cookies } from '@sveltejs/kit';
import { dispatch } from '$lib/server/api';

/**
 * Server-side page loads talk to the API through `dispatch`, not `fetch`.
 *
 * A universal load running during SSR that calls `fetch('/api/v1/...')` becomes
 * a subrequest: on the Worker that means a brand-new invocation (cold start,
 * its own store init and its own database round trip) for every call, and the
 * home page asks for eight. In-process dispatch does the same work inside the
 * request that is already running.
 */
export async function apiJson<T>(cookies: Cookies, path: string, fallback: T): Promise<T> {
	try {
		const url = new URL(path, 'http://ssr.internal');
		const res = await dispatch(
			new Request(url, { headers: { accept: 'application/json' } }),
			url,
			cookies
		);
		if (!res.ok) return fallback;
		return (await res.json()) as T;
	} catch (err) {
		console.error('[ssr] api failed', path, (err as Error).message);
		return fallback;
	}
}
