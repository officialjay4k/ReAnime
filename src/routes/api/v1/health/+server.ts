import type { RequestHandler } from './$types';
import {
	currentVersion,
	schemaName,
	storeBackend,
	storeFailedOver,
	storePreference
} from '$lib/server/doc-store';
import {
	db,
	initStore,
	storeBytes,
	storeDiagnostics,
	storeMetrics,
	storeReady,
	storeVersion
} from '$lib/server/db';
import { edgeMetrics } from '$lib/server/edge-cache';
import { buildInfo } from '$lib/server/build-info';
import { pgEnabled } from '$lib/server/pg';

// The liveness probe lives on its own route so its module graph stays small: the
// catch-all imports the whole feature surface and parses multi-megabyte catalog
// blobs, which a cold isolate pays for before answering a 40-byte check.
let last: { payload: string; at: number } | null = null;

const reply = (payload: string) =>
	new Response(payload, {
		headers: { 'content-type': 'application/json', 'cache-control': 'no-store' }
	});

export const GET: RequestHandler = async ({ url }: { url?: URL } = {}) => {
	const started = Date.now();
	// The 20s memo keeps a warm probe cheap; `?fresh=1` is for the guard that
	// compares the member count before and after a test run.
	const fresh = url?.searchParams.get('fresh') === '1';
	// `?store=1` loads the document so the member count is real; the default probe
	// stays cheap and reports null until a request has needed the store.
	const wantStore = url?.searchParams.get('store') === '1';
	if (!fresh && last && Date.now() - last.at < 20_000) return reply(last.payload);
	// A cold isolate answers from the built-in seed until a page request hydrates it,
	// so a store probe read `users: 0` against a full document and looked like data
	// loss. `?store=1` is the flag that says the count is wanted, so pay for the load.
	if (wantStore && !storeReady() && storeBackend() !== 'none') {
		await Promise.race([initStore(), new Promise((resolve) => setTimeout(resolve, 3_000))]);
	}

	let dbOk: boolean | null = null;
	if (storeBackend() !== 'none') {
		const probe = currentVersion().then(
			() => true,
			() => false
		);
		dbOk = await Promise.race([
			probe,
			new Promise<null>((resolve) => setTimeout(() => resolve(null), 60))
		]);
	}

	// `schema` and `store.version` are here because a deploy once pointed the app at
	// the other document and the probe still said UP while serving a frozen member
	// list. Both numbers are cheap: the schema is a constant, the version an integer
	// this isolate already tracks.
	const payload = JSON.stringify({
		status: dbOk === false ? 'DOWN' : 'UP',
		ok: dbOk !== false,
		database: pgEnabled() ? 'postgres' : 'json',
		// Which build answered: a worker left on an older commit is a fact a deploy
		// check compares, not something a visitor has to discover from a 404 chunk.
		build: buildInfo(),
		schema: schemaName(),
		// `preferred` is what the deployment asked for, `backend` what it is using: a
		// failover from a refusing Redis to Postgres has to be visible, not silent.
		preferred: storePreference(),
		backend: storeBackend(),
		failover: storeFailedOver(),
		latency_ms: Date.now() - started,
		uptime_s: Math.round(process.uptime()),
		// `hydrated` says whether the count came from the database or from a placeholder.
		users: storeReady() || wantStore ? db().users.length : null,
		// Diagnostics ride along whenever the store is asked for: a page that serves a
		// placeholder because Postgres was unreachable has to say so, and "UP" over an
		// empty member list is exactly the shape that hid it for an hour.
		store: storeReady()
			? { ...storeMetrics, version: storeVersion(), bytes: storeBytes(), ...storeDiagnostics() }
			: wantStore
				? { ...storeDiagnostics(), version: 0, bytes: 0 }
				: null,
		edge: { ...edgeMetrics },
		...(dbOk === null ? { checking: true } : {})
	});
	if (dbOk !== false) last = { payload, at: Date.now() };
	return reply(payload);
};
