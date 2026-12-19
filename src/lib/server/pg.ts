/**
 * Postgres backing for the JSON store.
 *
 * The whole document lives in one `jsonb` row (`cloudhub.state`), which keeps
 * the existing `db()` / `save()` API synchronous: `save()` schedules a write
 * and `flush()` (called from `hooks.server.ts`) awaits it before the response
 * is sent, so a request never returns before its data is durable.
 *
 * Chat is capped at 30 messages, so the document stays small (~100 KB).
 */
import { Pool } from 'pg';

const SCHEMA = process.env.PG_SCHEMA ?? 'reanime';

/**
 * On Cloudflare the Worker reaches Postgres through Hyperdrive, which keeps a
 * pool next to the database and hands out an already-open connection. Dialling
 * Supabase directly from every cold isolate is the cold-start cost: a TLS
 * handshake across regions, then the pooler's client limit once several
 * isolates are alive at once. The binding arrives on `event.platform`.
 */
let hyperdriveUrl: string | null = null;

export function usePlatform(platform: unknown): void {
	const env = (platform as { env?: Record<string, any> } | undefined)?.env;
	const connection = env?.HYPERDRIVE?.connectionString;
	if (typeof connection !== 'string' || !connection || connection === hyperdriveUrl) return;
	hyperdriveUrl = connection;
	if (pool) {
		const previous = pool;
		pool = null;
		previous.end().catch(() => {});
	}
}

const url = (): string => hyperdriveUrl ?? process.env.DATABASE_URL ?? '';

let pool: Pool | null = null;

export const pgEnabled = (): boolean => Boolean(url());

// pg-connection-string reads sslmode=require as verify-full, which rejects the
// pooler's chain; drop it and set ssl explicitly below.
function connectionString(): string {
	const source = url();
	if (!source) return '';
	const parsed = new URL(source);
	parsed.searchParams.delete('sslmode');
	return parsed.toString();
}

function getPool(): Pool {
	if (!pool) {
		const source = url();
		// Hyperdrive terminates TLS for us inside Cloudflare, so that socket is plain;
		// a bare Node process talking to Supabase needs TLS.
		const plain = Boolean(hyperdriveUrl) || source.includes('sslmode=disable');
		pool = new Pool({
			connectionString: connectionString(),
			// A handful of connections per isolate is plenty for one JSON document, and
			// the pooler's client limit is what a larger pool would exhaust.
			max: Number(process.env.PG_POOL_MAX ?? 3),
			idleTimeoutMillis: 10_000,
			// Every wait is bounded: a stalled connect or query used to hold the request
			// (and, through flush(), everyone else on the isolate) until the platform cut
			// the whole invocation off tens of seconds later.
			connectionTimeoutMillis: 5_000,
			query_timeout: 5_000,
			statement_timeout: 5_000,
			ssl: plain ? false : { rejectUnauthorized: false }
		});
		pool.on('error', (err) => console.error('[pg] idle client error', err.message));
	}
	return pool;
}

export async function query<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
	const res = await getPool().query(sql, params);
	return res.rows as T[];
}

/**
 * One probe query instead of three DDL statements on every cold start: the schema
 * only changes when a deploy creates it, so the common path is a single read.
 */
export async function ensureSchema(): Promise<void> {
	try {
		await query(`select 1 from ${SCHEMA}.state limit 1`);
		return;
	} catch {
		// Missing schema or table: create them once below.
	}
	await query(`create schema if not exists ${SCHEMA}`);
	await query(`
		create table if not exists ${SCHEMA}.state (
			id text primary key,
			doc jsonb not null,
			version bigint not null default 1,
			updated_at timestamptz not null default now()
		)
	`);
	await query(`revoke all on schema ${SCHEMA} from public`);
}

export async function loadDoc<T>(): Promise<{ doc: T; version: number } | null> {
	const rows = await query<{ doc: T; version: string }>(
		`select doc, version from ${SCHEMA}.state where id = 'main'`
	);
	if (!rows.length) return null;
	return { doc: rows[0].doc, version: Number(rows[0].version) };
}

/** Returns the new version, or null when another writer got there first. */
export async function writeDoc(doc: unknown, expectedVersion: number): Promise<number | null> {
	const rows = await query<{ version: string }>(
		`update ${SCHEMA}.state
    set doc = $1::jsonb, version = version + 1, updated_at = now()
  where id = 'main' and version = $2
  returning version`,
		[JSON.stringify(doc), expectedVersion]
	);
	return rows.length ? Number(rows[0].version) : null;
}

export async function insertDoc(doc: unknown): Promise<number> {
	const rows = await query<{ version: string }>(
		`insert into ${SCHEMA}.state (id, doc) values ('main', $1::jsonb)
 on conflict (id) do nothing
 returning version`,
		[JSON.stringify(doc)]
	);
	return rows.length ? Number(rows[0].version) : 1;
}

export async function currentVersion(): Promise<number> {
	const rows = await query<{ version: string }>(
		`select version from ${SCHEMA}.state where id = 'main'`
	);
	return rows.length ? Number(rows[0].version) : 0;
}
