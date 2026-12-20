/**
 * The scheduled backup, in plain Worker JavaScript.
 *
 * This is the same envelope the TypeScript module writes, but it cannot import
 * it: the Worker has no `node:zlib` and no `node:net`, so it reads the store over
 * Upstash's REST API and compresses with `CompressionStream`. The object it
 * writes is restorable by `scripts/backup-store-r2.ts`, which is the point — a
 * backup only one runtime can read is not a backup.
 *
 * Bindings: MEDIA (R2 bucket). Vars: UPSTASH_REDIS_REST_URL, UPSTASH_REDIS_REST_TOKEN.
 */

const MATCH = 'reanime:*';
const PREFIX = 'backups/store/';
const KEEP = 30;

/** @param {Uint8Array} data */
const hex = async (data) => {
	const digest = await crypto.subtle.digest('SHA-256', /** @type {any} */ (data));
	return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
};

/** @param {Record<string, any>} env */
const redis = (env) => /** @param {string[]} args */ async (args) => {
	const url = env.UPSTASH_REDIS_REST_URL;
	const token = env.UPSTASH_REDIS_REST_TOKEN;
	if (!url || !token) throw new Error('UPSTASH_REDIS_REST_URL/TOKEN not configured');
	const response = await fetch(url, {
		method: 'POST',
		headers: { Authorization: `Bearer ${token}`, 'content-type': 'application/json' },
		body: JSON.stringify(args)
	});
	const body = await response.json();
	if (!response.ok || body.error) throw new Error(body.error ?? `redis http ${response.status}`);
	return body.result;
};

/** Reads the keyspace into the shared snapshot shape. */
/** @param {Record<string, any>} env */
export async function snapshotStore(env) {
	const run = redis(env);
	/** @type {string[]} */
	const keys = [];
	let cursor = '0';
	do {
		const [next, page] = await run(['SCAN', cursor, 'MATCH', MATCH, 'COUNT', '500']);
		cursor = String(next);
		keys.push(...page);
	} while (cursor !== '0');
	keys.sort();
	/** @type {{ key: string, type: string, ttl: number, value: string | null }[]} */
	const rows = [];
	for (const key of keys) {
		const type = String(await run(['TYPE', key]));
		rows.push({
			key,
			type,
			ttl: Number(await run(['TTL', key])),
			value: type === 'string' ? await run(['GET', key]) : null
		});
	}
	const payload = JSON.stringify(rows);
	return {
		taken_at: new Date().toISOString(),
		match: MATCH,
		key_count: rows.length,
		bytes: new TextEncoder().encode(payload).length,
		sha256: await hex(new TextEncoder().encode(payload)),
		keys: rows
	};
}

/** Gzip through CompressionStream, which the Worker does have. */
/** @param {Uint8Array} bytes */
async function gzip(bytes) {
	const stream = new Blob([/** @type {any} */ (bytes)])
		.stream()
		.pipeThrough(new CompressionStream('gzip'));
	return new Uint8Array(await new Response(stream).arrayBuffer());
}

/** @param {Record<string, any>} env */
export async function runScheduledBackup(env) {
	if (!env?.MEDIA?.put) return { ok: false, reason: 'no MEDIA binding' };
	const snap = await snapshotStore(env);
	// An empty snapshot would rotate a good copy out on the retention schedule.
	if (!snap.key_count) return { ok: false, reason: 'store returned no keys' };
	if (!snap.keys.some((row) => row.key.includes(':doc:')))
		return { ok: false, reason: 'store returned no document key' };

	const body = await gzip(new TextEncoder().encode(JSON.stringify(snap)));
	const stamp = snap.taken_at.replace(/[:.]/g, '-');
	const key = `${PREFIX}${stamp}.json.gz`;
	await env.MEDIA.put(key, body, { httpMetadata: { contentType: 'application/gzip' } });

	const listed = await env.MEDIA.list({ prefix: PREFIX });
	const old = /** @type {{ key: string }[]} */ (listed?.objects ?? [])
		.map((object) => object.key)
		.sort()
		.reverse()
		.slice(KEEP);
	for (const key of old) await env.MEDIA.delete(key);

	return {
		ok: true,
		key,
		keys: snap.key_count,
		bytes: body.length,
		sha256: snap.sha256,
		expiring: snap.keys.filter((row) => row.ttl > 0).map((row) => row.key),
		pruned: old.length
	};
}

/** The Worker entry calls this; it must not hold the event open on a slow store. */
/**
 * @param {any} event
 * @param {Record<string, any>} env
 * @param {{ waitUntil?: (p: Promise<unknown>) => void }} [ctx]
 */
export async function scheduled(event, env, ctx) {
	const work = runScheduledBackup(env)
		.then((report) => console.log('[backup]', JSON.stringify(report)))
		.catch((error) => console.error('[backup] failed', String(error)));
	if (ctx?.waitUntil) ctx.waitUntil(work);
	else await work;
}
