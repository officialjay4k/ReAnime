import type { RequestHandler } from './$types';
import { robots } from '$lib/server/sitemaps';

export const GET: RequestHandler = ({ url }) =>
	new Response(robots(url.origin), {
		headers: {
			'content-type': 'text/plain; charset=utf-8',
			'cache-control': 'public, max-age=3600, s-maxage=3600'
		}
	});
