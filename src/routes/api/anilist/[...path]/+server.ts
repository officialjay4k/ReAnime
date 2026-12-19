import type { RequestHandler } from '@sveltejs/kit';

// AniList refuses Cloudflare Worker egress ("You have been manually blocked"),
// so the episode resolver calls AniList through this deployment instead.
const GRAPHQL = 'https://graphql.anilist.co';
const WEB = 'https://anilist.co';
const UA =
	'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_BODY = 16 * 1024;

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
	if (request.method !== 'GET' && request.method !== 'HEAD') {
		const body = await request.text();
		if (body.length > MAX_BODY)
			return new Response('{"error":"request too large"}', { status: 413 });
		headers.set('content-type', request.headers.get('content-type') ?? 'application/json');
		init.body = body;
	}

	const upstream = await fetch(target, init);
	const out = new Response(upstream.body, { status: upstream.status });
	out.headers.set('content-type', upstream.headers.get('content-type') ?? 'application/json');
	out.headers.set('cache-control', 'public, s-maxage=300, stale-while-revalidate=900');
	return out;
};

const handler: RequestHandler = ({ request, params }) =>
	forward(request, params.path?.split('/') ?? []);

export const GET = handler;
export const POST = handler;
