/**
 * Edge caching for anonymous traffic.
 *
 * A Worker response is never cached by Cloudflare on its own, so every visitor —
 * signed out or not — paid for an invocation, and a cold invocation is what the
 * slow page loads actually were. Anonymous documents and public API reads are
 * the same bytes for everyone, so they are stashed in the colo cache with a
 * short lifetime: the next visitor gets them without touching the Worker at all.
 *
 * Anything with a session cookie, and every write, bypasses this entirely.
 */

const TTL: Record<string, number> = { document: 30, api: 15 };
const STAMP = 'x-ra-cached-at';

const memory = new Map<
	string,
	{ body: string; type: string; at: number; extra: [string, string][] }
>();

const cacheApi = (): Cache | null => {
	try {
		return typeof caches !== 'undefined' && 'default' in caches ? (caches as any).default : null;
	} catch {
		return null;
	}
};

export const cacheKind = (pathname: string): 'document' | 'api' | null => {
	if (pathname.startsWith('/api/v1/')) {
		// Anything that reads or changes an account is personal, and `/auth` is a write.
		if (
			/^\/api\/v1\/(?:user|auth|notifications|messages|friends|admin|mod|tickets)(?:\/|$)/.test(
				pathname
			)
		)
			return null;
		return 'api';
	}
	if (/^\/(?:_app|api|audio|images|cosmetics|chess)\//.test(pathname)) return null;
	if (/\.[a-z0-9]+$/i.test(pathname)) return null;
	return 'document';
};

const fresh = (entry: { at: number }, ttl: number) => Date.now() - entry.at < ttl * 1000;

export async function readEdge(
	request: Request,
	kind: 'document' | 'api'
): Promise<Response | null> {
	if (request.method !== 'GET') return null;
	const ttl = TTL[kind];
	const key = request.url;
	const hit = memory.get(key);
	if (hit && fresh(hit, ttl)) {
		const headers = new Headers(hit.extra);
		headers.set('content-type', hit.type);
		headers.set('x-ra-cache', 'memory');
		return new Response(hit.body, { status: 200, headers });
	}
	const api = cacheApi();
	if (!api) return null;
	try {
		const cached = await api.match(new Request(key, { method: 'GET' }));
		if (!cached) return null;
		const at = Number(cached.headers.get(STAMP) ?? 0);
		if (!at || !fresh({ at }, ttl)) return null;
		const headers = new Headers(cached.headers);
		headers.delete(STAMP);
		headers.set('x-ra-cache', 'edge');
		return new Response(cached.body, { status: 200, headers });
	} catch {
		return null;
	}
}

export async function writeEdge(
	request: Request,
	kind: 'document' | 'api',
	response: Response
): Promise<void> {
	if (request.method !== 'GET' || response.status !== 200) return;
	if (response.headers.has('set-cookie')) return;
	const type = response.headers.get('content-type') ?? '';
	if (!/^(?:text\/|application\/(?:json|javascript))/.test(type)) return;
	try {
		const body = await response.clone().text();
		const extra: [string, string][] = [];
		for (const name of ['content-type', 'content-language', 'vary', 'cache-control']) {
			const value = response.headers.get(name);
			if (value) extra.push([name, value]);
		}
		memory.set(request.url, { body, type, at: Date.now(), extra });
		const api = cacheApi();
		if (!api) return;
		const headers = new Headers(extra);
		headers.set('content-type', type);
		headers.set(STAMP, String(Date.now()));
		await api.put(new Request(request.url, { method: 'GET' }), new Response(body, { headers }));
	} catch {
		// A cache miss is always safe: the request just runs as it would without this.
	}
}
