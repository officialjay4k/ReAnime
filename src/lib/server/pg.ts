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

// The live deployment keeps its document in the `cloudhub` schema. Workers hand
// bindings to the request, not to the module, so the name arrives per request.
let SCHEMA = process.env.PG_SCHEMA ?? 'reanime';
export const setSchema = (name?: string): void => {
	if (name) SCHEMA = name;
};

// On Workers the origin comes from the Hyperdrive binding, which the request
// hook hands over; everywhere else it is plain DATABASE_URL.
let boundUrl: string | null = null;
let pool: Pool | null = null;

export const setDatabaseUrl = (next: string | null): void => {
	if (!next || next === boundUrl) return;
	boundUrl = next;
	void pool?.end().catch(() => {});
	pool = null;
};

const url = (): string => boundUrl ?? process.env.DATABASE_URL ?? '';

export const pgEnabled = (): boolean => Boolean(url());

/**
 * Workers scope sockets to the request that opened them, so a pooled connection
 * cannot be handed to the next one. Close it once the response is written.
 */
export const closePool = async (): Promise<void> => {
	const open = pool;
	pool = null;
	if (open) await open.end().catch(() => {});
};

// pg-connection-string reads sslmode=require as verify-full, which rejects the
// pooler's chain; drop it and set ssl explicitly below.
function connectionString(): string {
	const raw = url();
	if (!raw) return '';
	const parsed = new URL(raw);
	parsed.searchParams.delete('sslmode');
	return parsed.toString();
}

let requestSeq = 0;
let poolSeq = -1;

/** Workers bind a socket to the request that opened it: a pool left over from an
 *  earlier request answers with a closed socket, or never answers at all. */
export const beginRequest = (): void => {
	requestSeq += 1;
};

function getPool(): Pool {
	if (pool && poolSeq === requestSeq) return pool;
	if (pool) {
		const stale = pool;
		pool = null;
		if (stale.totalCount === stale.idleCount) void stale.end().catch(() => {});
	}
	poolSeq = requestSeq;
	if (!pool) {
		// Hyperdrive already terminates TLS for the origin; a local or plain socket
		// connection must not ask for it.
		const host = new URL(connectionString()).hostname;
		const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
		const connectStarted = Date.now();
		pool = new Pool({
			connectionString: connectionString(),
			max: Number(process.env.PG_POOL_MAX ?? 1),
			idleTimeoutMillis: 10_000,
			// Workers cancel a request that never answers, so a stalled socket has to fail
			// on its own timer instead of holding the page open.
			connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT ?? 3_000),
			keepAlive: true,
			statement_timeout: Number(process.env.PG_QUERY_TIMEOUT ?? 8_000),
			// Client-side guard as well: a pooler that stops answering must not leave the
			// awaiting request (and every request behind it) pending.
			query_timeout: Number(process.env.PG_QUERY_TIMEOUT ?? 8_000),
			ssl: local || url().includes('sslmode=disable') ? false : { rejectUnauthorized: false }
		});
		// Sent on the connection itself: the pooler may drop a startup parameter, and a
		// query that outlives the request holds a pooled connection the next one needs.
		// No query on a freshly connected client: the pool hands that same client to the
		// request that triggered the connect, so a SET submitted here queues ahead of the
		// request's own statement on one connection and, when the pooler stalls, leaves both
		// waiting. statement_timeout travels as a startup parameter instead.
		pool.on('connect', () => {
			console.log('[pg] connected in', Date.now() - connectStarted, 'ms');
		});
		pool.on('error', (err) => console.error('[pg] idle client error', err.message));
	}
	return pool;
}

// A pooler that is briefly out of slots answers with a connect timeout rather than a
// closed socket, and the next attempt lands on a fresh connection either way.
// A pooler can accept the socket and then never finish the startup handshake, which
// leaves the single pooled client pending forever and every later request queued behind
// it. Each statement therefore carries a hard deadline; a deadline counts as a lost
// connection, so the pool is dropped and the retry lands on a fresh socket.
const QUERY_DEADLINE = Number(process.env.PG_QUERY_DEADLINE ?? 4_000);

function withDeadline<T>(work: Promise<T>, ms = QUERY_DEADLINE): Promise<T> {
	return new Promise<T>((resolve, reject) => {
		const timer = setTimeout(() => reject(new Error('pg deadline exceeded')), ms);
		work.then(
			(value) => {
				clearTimeout(timer);
				resolve(value);
			},
			(err) => {
				clearTimeout(timer);
				reject(err);
			}
		);
	});
}

const CONNECTION_LOST =
	/socket has been closed|Connection terminated|ECONNRESET|EPIPE|not queryable|timeout exceeded|ECONNREFUSED|ETIMEDOUT|getaddrinfo|Connection refused|deadline exceeded/i;

export async function query<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
	try {
		const started = Date.now();
		const res = await withDeadline(getPool().query(sql, params));
		const spent = Date.now() - started;
		if (spent > 500)
			console.log('[pg] slow query', spent, 'ms', sql.slice(0, 60).replace(/\s+/g, ' '));
		return res.rows as T[];
	} catch (err) {
		// Hyperdrive recycles idle sockets under us; a pooled client that was closed
		// mid-flight fails once and the retry lands on a fresh connection.
		if (!CONNECTION_LOST.test(err instanceof Error ? err.message : String(err))) throw err;
		// The pooler refuses or stalls a connect now and then; a fresh connection a moment
		// later usually lands, so try a few times before failing the request.
		let lastError: unknown = err;
		for (let attempt = 0; attempt < 3; attempt++) {
			try {
				await dropPool();
				const res = await withDeadline(getPool().query(sql, params));
				return res.rows as T[];
			} catch (retryError) {
				lastError = retryError;
				if (
					!CONNECTION_LOST.test(
						retryError instanceof Error ? retryError.message : String(retryError)
					)
				)
					throw retryError;
			}
		}
		throw lastError;
	}
}

async function dropPool(): Promise<void> {
	const dead = pool;
	pool = null;
	try {
		await dead?.end();
	} catch {
		/* the socket is already gone */
	}
}

export async function ensureSchema(): Promise<void> {
	// One round trip: a cold isolate pays the TLS and pooler handshake once, not four times.
	await query(`
create schema if not exists ${SCHEMA};
create table if not exists ${SCHEMA}.state (
id text primary key,
doc jsonb not null,
version bigint not null default 1,
updated_at timestamptz not null default now()
);
revoke all on schema ${SCHEMA} from public;
`);
}

export const stateTable = (): string => `${SCHEMA}.state`;

/**
 * Rows that must land on their own, without waiting for the document diff.
 *
 * A sign-in, a sign-up and a progress tick are each a single row appended to an
 * array. Sending them as one targeted statement means a concurrent writer can
 * never win the race and drop them: the diff-based commit reloads the document,
 * and a row added between the reload and the write would be lost with it.
 */
export async function appendRow(list: string, row: unknown, key: string, value: string): Promise<void> {
	try {
		await query(
			`update ${SCHEMA}.state s
			    set doc = jsonb_set(s.doc, array[$1], (s.doc -> $1) || jsonb_build_array($2::jsonb)),
			        version = version + 1,
			        updated_at = now()
			  where s.id = 'main'
			    and not exists (select 1 from jsonb_array_elements(s.doc -> $1) r where r ->> $3 = $4)`,
			[list, JSON.stringify(row), key, value]
		);
	} catch (err) {
		console.error(`[pg] append ${list} failed:`, (err as Error).message);
	}
}

/** Replaces a row matched on three columns, appending it when absent. */
export async function replaceRow(
	list: string,
	row: unknown,
	match: Record<string, string>
): Promise<void> {
	const keys = Object.keys(match);
	const test = keys.map((k, i) => `r ->> $${i + 3} = $${i + 3 + keys.length}`).join(' and ');
	try {
		await query(
			`update ${SCHEMA}.state s
			    set doc = jsonb_set(
			            s.doc,
			            array[$1],
			            (select coalesce(jsonb_agg(r), '[]'::jsonb)
			               from jsonb_array_elements(s.doc -> $1) r
			              where not (${test}))
			            || jsonb_build_array($2::jsonb)),
			        version = version + 1,
			        updated_at = now()
			  where s.id = 'main'`,
			[list, JSON.stringify(row), ...keys, ...keys.map((k) => match[k])]
		);
	} catch (err) {
		console.error(`[pg] replace ${list} failed:`, (err as Error).message);
	}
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
