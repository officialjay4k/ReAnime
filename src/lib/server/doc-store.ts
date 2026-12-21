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
	writeDoc as pgWriteDoc,
	writeCollection as pgWriteCollection,
	insertDoc as pgInsertDoc,
	currentVersion as pgCurrentVersion,
	schemaName
} from '$lib/server/pg';
import { upstashEnabled, redis } from '$lib/server/upstash';

export type StoreBackend = 'redis' | 'postgres' | 'none';

export const storeBackend = (): StoreBackend =>
	upstashEnabled() ? 'redis' : pgEnabled() ? 'postgres' : 'none';

export const storeEnabled = (): boolean => storeBackend() !== 'none';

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
	if (upstashEnabled()) return;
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
const MEMO_MS = 3000;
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

async function readDocFromStore<T>(): Promise<{ doc: T; version: number } | null> {
	if (!upstashEnabled()) return pgLoadDoc<T>();
	const raw = await redis<string>(['GET', docKey()]);
	if (!raw) return null;
	const state = JSON.parse(raw) as StoredDoc<T>;
	if (!state?.doc) return null;
	return { doc: state.doc, version: Number(state.version) || 0 };
}

export async function writeDoc(doc: unknown, expectedVersion: number): Promise<number | null> {
	forgetDoc();
	if (!upstashEnabled()) return pgWriteDoc(doc, expectedVersion);
	const payload = JSON.stringify({ version: expectedVersion, doc });
	return versionOf(
		await redis(['EVAL', CAS_WRITE, 2, docKey(), versionKey(), String(expectedVersion), payload])
	);
}

export async function writeCollection(
	collection: string,
	rows: unknown[],
	expectedVersion: number
): Promise<number | null> {
	forgetDoc();
	if (!upstashEnabled()) return pgWriteCollection(collection, rows, expectedVersion);
	return versionOf(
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
	if (!upstashEnabled()) return pgInsertDoc(doc);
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
}

export async function currentVersion(): Promise<number> {
	if (!upstashEnabled()) return pgCurrentVersion();
	const stored = Number(await redis<string>(['GET', versionKey()]));
	if (Number.isFinite(stored) && stored > 0) return stored;
	const row = await loadDoc<unknown>();
	return row?.version ?? 0;
}

export { schemaName };
