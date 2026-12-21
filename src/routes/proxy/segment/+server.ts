import type { RequestHandler } from '@sveltejs/kit';
import { dispatch } from '$lib/server/api';

const handler: RequestHandler = ({ request, url, cookies }) => {
        const target = new URL(url);
        target.pathname = '/api/v1/proxy/segment';
        return dispatch(new Request(target, request), target, cookies);
};

export const GET = handler;
