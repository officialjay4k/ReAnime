/**
 * The one document, kept in Upstash Redis when it is configured, in Postgres otherwise.
 *
 * Both stores keep the same shape: one JSON document plus a version that every write
 * has to name, so a write from a slow request cannot overwrite a newer one. Redis is
 * preferred on Workers because it is a single HTTPS call: the Supabase pooler has to
 * hand a socket to each request and sometimes takes minutes, which lost the writes
 * that had already been answered.
 *
 * The document is small (tens of kilobytes), so it travels whole. The collection
 * write exists because Postgres can patch one key in place; here the whole value is
 * rewritten either way, and the caller's version check is what keeps it safe.
 */
import {
	pgEnabled,
	ensureSchema as pgEnsureSchema,
	loadDoc as pgLoadDoc,
	loadCollection as pgLoadCollection,
	writeDoc as pgWriteDoc,
	writeCollection as pgWriteCollection,
	insertDoc as pgInsertDoc,
	currentVersion as pgCurrentVersion,
	schemaName
} from '$lib/server/pg';
import { upstashEnabled, redis } from '$lib/server/upstash';

export type StoreBackend = 'redis' | 'postgres' | 'none';

/**
 * Redis is the preferred store and Postgres is the floor.
 *
 * Production once answered 403 to every Upstash call while Postgres held a complete
 * document: reads came back empty, and the site served "no such user" over four
 * real accounts. One failed call now pins the isolate to Postgres for its lifetime
 * -- deliberately not for a cooldown, because switching back mid-era would serve
 * the stale copy the other store happens to hold -- and says so in the health probe.
 */
let failedOverTo: 'postgres' | null = null;

const redisRequested = (): boolean => process.env.STORE_REDIS_ENABLED === 'true';

// Upstash is currently unavailable in production. Until its credentials are
// repaired, keep the document on Postgres instead of probing a dead Redis from
// every fresh isolate. Set STORE_REDIS_ENABLED=true to opt back in.
const useRedis = (): boolean => redisRequested() && upstashEnabled() && failedOverTo === null;

const noteFailure = (err: unknown): void => {
	if (!upstashEnabled() || failedOverTo) return;
	failedOverTo = 'postgres';
	console.error('[store] redis unavailable, using postgres instead:', (err as Error)?.message);
};

export const storeBackend = (): StoreBackend =>
	useRedis() ? 'redis' : pgEnabled() ? 'postgres' : 'none';

export const storeEnabled = (): boolean => storeBackend() !== 'none';

/** What the deployment asked for, next to what it is actually using. */
export const storePreference = (): 'redis' | 'postgres' | 'none' =>
	redisRequested() && upstashEnabled() ? 'redis' : pgEnabled() ? 'postgres' : 'none';
export const storeFailedOver = (): boolean => failedOverTo !== null;

/**
 * Reads and writes answer from the same store; a throw is the only failure signal.
 *
 * A pooler that accepts the connection and then says nothing throws nothing, so the
 * wait is bounded here as well: past `STORE_BUDGET` the call is abandoned, the
 * isolate pins to Postgres, and the request is served from the floor.
 * The budget used to be five seconds, which a dead Upstash turned into a five second
 * floor on the first store call of every fresh isolate: Cloudflare starts isolates
 * constantly, so comments and posts kept landing on the full wait. A REST round trip
 * answers in tens of milliseconds when it answers at all, so the budget is short and
 * one ping per isolate decides whether the document is even worth asking for.
 */
const STORE_BUDGET = Number(process.env.STORE_FAILOVER_MS ?? 1_200);
const PROBE_BUDGET = Number(process.env.STORE_PROBE_MS ?? 400);

/** One ping per isolate: null until asked, false once Redis has failed to answer. */
let probed: boolean | null = null;

async function redisAlive(): Promise<boolean> {
	if (probed !== null) return probed;
	if (!upstashEnabled()) {
		probed = false;
		return false;
	}
	try {
		const pong = await Promise.race([
			redis<string>(['PING']),
			new Promise<never>((_, reject) => {
				const timer = setTimeout(() => reject(new Error('ping budget spent')), PROBE_BUDGET);
				timer.unref?.();
			})
		]);
		probed = pong === 'PONG';
	} catch {
		probed = false;
	}
	if (!probed) {
		failedOverTo = 'postgres';
		console.warn('[store] redis did not answer a ping, using postgres');
	}
	return probed;
}

async function preferRedis<T>(call: () => Promise<T>, fallback: () => Promise<T>): Promise<T> {
	if (!useRedis()) return fallback();
	if (!(await redisAlive())) return fallback();
	const slow = new Promise<never>((_, reject) => {
		const timer = setTimeout(
			() => reject(new Error(`redis did not answer in ${STORE_BUDGET}ms`)),
			STORE_BUDGET
		);
		timer.unref?.();
	});
	const work = call();
	// The abandoned call still settles; its rejection must not surface as unhandled.
	work.catch(() => {});
	try {
		return await Promise.race([work, slow]);
	} catch (err) {
		noteFailure(err);
		if (pgEnabled()) return fallback();
		throw err;
	}
}

/**
 * Bumped when a cache entry has to be abandoned rather than edited. The value
 * carries a squashed epoch so the reader simply misses the poisoned key and
 * refills from Postgres, which is what a stale document cannot do on its own.
 */
const DOC_EPOCH = 'e2';
const docKey = (): string => `reanime:doc:${schemaName()}:${DOC_EPOCH}`;
/** The version alone, so a request can tell whether the document moved without
 * pulling fourteen kilobytes to find out. */
const versionKey = (): string => `reanime:doc:${schemaName()}:${DOC_EPOCH}:version`;

interface StoredDoc<T> {
	version: number;
	doc: T;
}

/**
 * Writes the whole document if the stored version is the one the caller read.
 *
 * Compare-and-set in Lua: the read, the check and the write are one command, so two
 * isolates cannot both pass the check.
 */
const CAS_WRITE = `
local current = redis.call('GET', KEYS[1])
if not current then return nil end
local state = cjson.decode(current)
if tonumber(state.version) ~= tonumber(ARGV[1]) then return nil end
local next = cjson.decode(ARGV[2])
next.version = tonumber(ARGV[1]) + 1
redis.call('SET', KEYS[1], cjson.encode(next))
redis.call('SET', KEYS[2], tostring(next.version))
return tostring(next.version)
`;

const CAS_COLLECTION = `
local current = redis.call('GET', KEYS[1])
if not current then return nil end
local state = cjson.decode(current)
if tonumber(state.version) ~= tonumber(ARGV[1]) then return nil end
state.doc[ARGV[2]] = cjson.decode(ARGV[3])
state.version = tonumber(ARGV[1]) + 1
redis.call('SET', KEYS[1], cjson.encode(state))
redis.call('SET', KEYS[2], tostring(state.version))
return tostring(state.version)
`;

const versionOf = (result: unknown): number | null => {
	const n = Number(result);
	return Number.isFinite(n) && n > 0 ? n : null;
};

export async function ensureSchema(): Promise<void> {
	if (useRedis()) return;
	if (pgEnabled()) await pgEnsureSchema();
}

/**
 * A copy of the document kept for the life of the isolate.
 *
 * A page asks for the document several times over (shell, catalogue, the viewer's
 * own rows), and every ask was a store round trip -- on a busy edge that is the
 * request volume the database bills for. The copy is short-lived on purpose: a write
 * from another isolate has to appear quickly, and this isolate's own writes drop it.
 */
const MEMO_MS = 10_000; // egress guardrail: longer memo, fewer whole-document reads from Postgres
let memo: { doc: unknown; version: number; at: number } | null = null;

export function forgetDoc() {
	memo = null;
}

export async function loadDoc<T>(): Promise<{ doc: T; version: number } | null> {
	if (memo && Date.now() - memo.at < MEMO_MS) {
		return { doc: memo.doc as T, version: memo.version };
	}
	const row = await readDocFromStore<T>();
	if (row) memo = { doc: row.doc, version: row.version, at: Date.now() };
	return row;
}

/**
 * One collection, straight from Postgres. The Redis backend has no narrow
 * read, so it returns null and callers fall back to a full sync.
 */
export async function loadCollection(
	key: string
): Promise<{ value: unknown; version: number } | null> {
	if (useRedis()) return null;
	try {
		return await pgLoadCollection(key);
	} catch {
		return null;
	}
}

async function readDocFromStore<T>(): Promise<{ doc: T; version: number } | null> {
	return preferRedis(
		async () => {
			const raw = await redis<string>(['GET', docKey()]);
			if (!raw) return null;
			const state = JSON.parse(raw) as StoredDoc<T>;
			if (!state?.doc) return null;
			return { doc: state.doc, version: Number(state.version) || 0 };
		},
		() => pgLoadDoc<T>()
	);
}

export async function writeDoc(doc: unknown, expectedVersion: number): Promise<number | null> {
	forgetDoc();
	return preferRedis(
		async () => {
			const payload = JSON.stringify({ version: expectedVersion, doc });
			return versionOf(
				await redis([
					'EVAL',
					CAS_WRITE,
					2,
					docKey(),
					versionKey(),
					String(expectedVersion),
					payload
				])
			);
		},
		() => pgWriteDoc(doc, expectedVersion)
	);
}

export async function writeCollection(
	collection: string,
	rows: unknown[],
	expectedVersion: number
): Promise<number | null> {
	forgetDoc();
	return preferRedis(
		async () =>
			versionOf(
				await redis([
					'EVAL',
					CAS_COLLECTION,
					2,
					docKey(),
					versionKey(),
					String(expectedVersion),
					collection,
					JSON.stringify(rows)
				])
			),
		() => pgWriteCollection(collection, rows, expectedVersion)
	);
}

/**
 * Writes the first copy of the document.
 *
 * An empty Redis is a fresh deployment, unless Postgres already holds a document:
 * then this is the moment the live data moves over, and copying it beats seeding
 * an empty site over the top of real accounts.
 */
export async function insertDoc(doc: unknown): Promise<number> {
	if (!useRedis()) return pgInsertDoc(doc);
	try {
		if (pgEnabled()) {
			const existing = await pgLoadDoc<unknown>().catch(() => null);
			if (existing) {
				const payload = JSON.stringify({ version: existing.version, doc: existing.doc });
				const wrote = await redis(['SET', docKey(), payload, 'NX']);
				if (wrote === 'OK') return existing.version;
			}
		}
		const payload = JSON.stringify({ version: 1, doc });
		await redis(['SET', docKey(), payload, 'NX']);
		const row = await loadDoc<unknown>();
		return row?.version ?? 1;
	} catch (err) {
		noteFailure(err);
		if (pgEnabled()) return pgInsertDoc(doc);
		throw err;
	}
}

export async function currentVersion(): Promise<number> {
	return preferRedis(
		async () => {
			const stored = Number(await redis<string>(['GET', versionKey()]));
			if (Number.isFinite(stored) && stored > 0) return stored;
			const row = await loadDoc<unknown>();
			return row?.version ?? 0;
		},
		() => pgCurrentVersion()
	);
}

export { schemaName };
