import type { RequestHandler } from '@sveltejs/kit';
import { dispatch } from '$lib/server/api';

// v1 asked for `/proxy/hls`; the relay lives under the versioned API, so the
// path is rewritten rather than the handler duplicated.
const handler: RequestHandler = ({ request, url, cookies }) => {
        const target = new URL(url);
        target.pathname = '/api/v1/proxy/hls';
        return dispatch(new Request(target, request), target, cookies);
};

export const GET = handler;
