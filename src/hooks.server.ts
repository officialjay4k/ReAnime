import type { Handle } from '@sveltejs/kit';
import { initStore, refreshStore, flush } from '$lib/server/db';

/**
 * Load the store once per process and make sure writes are durable before the
 * response leaves, so a serverless instance can be recycled at any point.
 */
export const handle: Handle = async ({ event, resolve }) => {
await initStore();
	await refreshStore();
const response = await resolve(event);
await flush();
return response;
};
