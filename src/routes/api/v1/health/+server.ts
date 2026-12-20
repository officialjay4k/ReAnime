import type { RequestHandler } from './$types';
import { currentVersion, pgEnabled } from '$lib/server/pg';
import { db, storeMetrics, storeReady } from '$lib/server/db';
import { edgeMetrics } from '$lib/server/edge-cache';

// The liveness probe lives on its own route so its module graph stays small: the
// catch-all imports the whole feature surface and parses multi-megabyte catalog
// blobs, which a cold isolate pays for before answering a 40-byte check.
let last: { payload: string; at: number } | null = null;

const reply = (payload: string) =>
	new Response(payload, {
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
	});

export const GET: RequestHandler = async () => {
	const started = Date.now();
	if (last && Date.now() - last.at < 20_000) return reply(last.payload);

	let dbOk: boolean | null = null;
	if (pgEnabled()) {
		const probe = currentVersion().then(
			() => true,
			() => false
		);
		dbOk = await Promise.race([
			probe,
			new Promise<null>((resolve) => setTimeout(() => resolve(null), 60))
		]);
	}

	const payload = JSON.stringify({
		status: dbOk === false ? 'DOWN' : 'UP',
		ok: dbOk !== false,
		database: pgEnabled() ? 'postgres' : 'json',
		latency_ms: Date.now() - started,
		uptime_s: Math.round(process.uptime()),
		users: storeReady() ? db().users.length : null,
		store: storeReady() ? { ...storeMetrics } : null,
		edge: { ...edgeMetrics },
		...(dbOk === null ? { checking: true } : {})
	});
	if (dbOk !== false) last = { payload, at: Date.now() };
	return reply(payload);
};
