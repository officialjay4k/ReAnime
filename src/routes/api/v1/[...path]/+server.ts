import type { RequestHandler } from '@sveltejs/kit';
import { dispatch } from '$lib/server/api';

// `/api/v1/*` is a single controlled surface; the table lives in $lib/server/api
// so the endpoint catalogue and the implementation stay in one place.
const handler: RequestHandler = ({ request, url, cookies }) => dispatch(request, url, cookies);

export const GET = handler;
export const POST = handler;
export const PATCH = handler;
export const PUT = handler;
export const DELETE = handler;
