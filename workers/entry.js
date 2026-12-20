/**
 * Worker entry: the SvelteKit handler plus a scheduled trigger.
 *
 * `adapter-cloudflare` emits a module that exports `fetch` and nothing else, so
 * a cron binding has nowhere to land. This wrapper re-exports that fetch and adds
 * `scheduled`, which calls the maintenance endpoint on the site itself — the cron
 * runs in the same deploy path as everything else, with no second worker to keep
 * in step.
 *
 * Deploy: `wrangler.toml` points `main` at this file.
 */
import app from '../.svelte-kit/cloudflare/_worker.js';

const APP_URL = 'https://ch.4kun.top';

export default {
fetch(request, env, ctx) {
return app.fetch(request, env, ctx);
},

async scheduled(event, env, ctx) {
const token = env?.MAINTENANCE_TOKEN;
if (!token) {
// Fail loudly: a silent no-op here looks exactly like a healthy cron.
console.error('[cron] MAINTENANCE_TOKEN is not set; nothing was pruned');
return;
}
const run = (async () => {
const started = Date.now();
const response = await fetch(`${APP_URL}/api/v1/maintenance`, {
method: 'POST',
headers: { authorization: `Bearer ${token}` }
}).catch((err) => {
console.error('[cron] maintenance unreachable', err?.message ?? err);
return null;
});
if (!response) return;
const body = await response.json().catch(() => null);
if (!response.ok) {
console.error('[cron] maintenance failed', response.status, body);
return;
}
console.log('[cron] maintenance', JSON.stringify(body), `${Date.now() - started}ms`);
})();
if (ctx?.waitUntil) ctx.waitUntil(run);
else await run;
}
};
