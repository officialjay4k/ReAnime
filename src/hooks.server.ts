import type { Handle, HandleServerError } from '@sveltejs/kit';
import { initStore, refreshStore, flush } from '$lib/server/db';
import { initSentry, captureError } from '$lib/server/sentry';

/**
 * Load the store once per process, pull any newer revision another instance
 * committed, and make sure our own writes are durable before the response
 * leaves, so a serverless instance can be recycled at any point.
 */
export const handle: Handle = async ({ event, resolve }) => {
initSentry();
await initStore();
await refreshStore();
const response = await resolve(event);
await flush();
return response;
};

export const handleError: HandleServerError = ({ error, event, status, message }) => {
if (status !== 404) {
captureError(error, { path: event.url.pathname, status });
}
return { message };
};
