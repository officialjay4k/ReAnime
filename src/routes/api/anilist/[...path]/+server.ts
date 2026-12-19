import type { RequestHandler } from '@sveltejs/kit';
import { localAniList } from '$lib/server/anilist-local';

// AniList refuses Cloudflare Worker egress ("You have been manually blocked"),
// so the episode resolver calls AniList through this deployment instead.
const GRAPHQL = 'https://graphql.anilist.co';
const WEB = 'https://anilist.co';
const UA =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_BODY = 16 * 1024;

// AniList allows about ninety requests a minute per address and answers 429 past
// that, so an identical query is answered from memory for a while.
const MEMO_TTL = 10 * 60_000;
const MEMO_LIMIT = 500;
const memo = new Map<string, { at: number; body: string }>();

const memoised = (key: string): string | null => {
	const hit = memo.get(key);
	if (!hit) return null;
	if (Date.now() - hit.at > MEMO_TTL) {
		memo.delete(key);
		return null;
	}
	return hit.body;
};

const remember = (key: string, body: string): void => {
	if (memo.size >= MEMO_LIMIT) memo.delete(memo.keys().next().value as string);
	memo.set(key, { at: Date.now(), body });
};

const cachedResponse = (body: string) =>
	new Response(body, {
		headers: {
			'content-type': 'application/json',
			'cache-control': 'public, s-maxage=300, stale-while-revalidate=900'
		}
	});

const forward = async (request: Request, segments: string[]) => {
	const path = segments.join('/');
	const web = path === 'web' || path.startsWith('web/');
	const rest = web ? path.replace(/^web\/?/, '') : path;
	const target = web ? `${WEB}/${rest}` : GRAPHQL;

	const headers = new Headers({ accept: request.headers.get('accept') ?? 'application/json' });
	headers.set('user-agent', UA);
	headers.set('origin', WEB);
	headers.set('referer', `${WEB}/`);

	const init: RequestInit = { method: request.method, headers, redirect: 'follow' };
	let cacheKey = '';
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		const body = await request.text();
		if (body.length > MAX_BODY)
			return new Response('{"error":"request too large"}', { status: 413 });
		headers.set('content-type', request.headers.get('content-type') ?? 'application/json');
		init.body = body;
		cacheKey = `${target}|${body}`;
		const hit = memoised(cacheKey);
		if (hit) return cachedResponse(hit);
	}

	const upstream = await fetch(target, init);
	if (cacheKey && upstream.ok) {
		const text = await upstream.text();
		remember(cacheKey, text);
		return cachedResponse(text);
	}

	const out = new Response(upstream.body, { status: upstream.status });
	out.headers.set('content-type', upstream.headers.get('content-type') ?? 'application/json');
	out.headers.set('cache-control', 'public, s-maxage=300, stale-while-revalidate=900');
	return out;
};

const handler: RequestHandler = async ({ request, params }) => {
	const segments = params.path?.split('/') ?? [];
	// The resolver asks for a title it already knows the id of; answering from the
	// mirrored snapshot keeps provider lookup working when AniList refuses our egress.
	if (request.method === 'POST' && segments.join('/') === 'graphql') {
		const local = localAniList(await request.clone().text());
		if (local) return cachedResponse(local);
	}
	return forward(request, segments);
};

export const GET = handler;
export const POST = handler;
