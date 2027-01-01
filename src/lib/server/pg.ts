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

// The live deployment keeps its document in the `reanime` schema — `wrangler.toml`
// names it, and `tests/schema-config.test.ts` fails if the two ever disagree. A
// deploy that flipped the name would repoint production at a stale document.
// Workers hand bindings to the request, not to the module, so the name arrives per
// request.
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

/**
 * A unit test sets REANIME_TEST_STORE and must never reach a real database: the
 * fixtures sign up accounts, and a store they can see is a store they pollute.
 * The check sits here rather than only in the test setup so an import order that
 * re-exports DATABASE_URL still cannot open a socket.
 */
const url = (): string =>
	process.env.REANIME_TEST_STORE === '1' ? '' : (boundUrl ?? process.env.DATABASE_URL ?? '');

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
/** Supabase answers on two poolers: 5432 keeps one server connection per client
 *  for the client's whole life, 6543 borrows a server connection per statement
 *  and hands it straight back. Transaction mode keeps a small set of server
 *  connections warm, so a request never waits for a fresh backend. */
export const transactionPooler = (): boolean => process.env.PG_POOLER !== 'session';

function connectionString(): string {
	const raw = url();
	if (!raw) return '';
	const parsed = new URL(raw);
	parsed.searchParams.delete('sslmode');
	if (
		parsed.hostname.endsWith('.pooler.supabase.com') &&
		parsed.port === '5432' &&
		transactionPooler()
	) {
		parsed.port = '6543';
	}
	return parsed.toString();
}

/** workerd gives a socket to the request that opened it, so a pool cannot be
 *  shared there. Node keeps its sockets, and one shared pool is exactly what
 *  stops every request from paying a cold connect. */
const onWorkers = (): boolean =>
	typeof navigator !== 'undefined' && /Cloudflare-Workers/i.test(navigator.userAgent ?? '');

let requestSeq = 0;
let poolSeq = -1;

/** Workers bind a socket to the request that opened it: a pool left over from an
 *  earlier request answers with a closed socket, or never answers at all. */
export const beginRequest = (): void => {
	requestSeq += 1;
};

/**
 * One statement at a time per pool on Workers.
 *
 * Workerd scopes a socket to the invocation that opened it, so a query that lands
 * on a socket from an earlier request never settles -- which surfaced as a
 * four-second "pg deadline exceeded" on sign-up, comment deletes and votes, and
 * as a 401 whenever the session lookup behind it lost the same race. Requests now
 * rotate the pool (`beginRequest`) and queue behind each other inside it.
 */
const queues = new WeakMap<Pool, Promise<unknown>>();
function serialise<T>(pool: Pool, work: () => Promise<T>): Promise<T> {
	const previous = queues.get(pool) ?? Promise.resolve();
	const run = previous.then(work, work);
	queues.set(
		pool,
		run.catch(() => {})
	);
	return run;
}

function getPool(): Pool {
	// Only Workers need a pool per request: the socket dies with the invocation
	// there. A Node process keeps its sockets, so rotating would open a fresh
	// connection for every request and exhaust the pooler’s ceiling.
	const rotating = onWorkers();
	if (pool && (!rotating || poolSeq === requestSeq)) return pool;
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
		const workers = rotating;
		pool = new Pool({
			connectionString: connectionString(),
			// One client per request is a Worker's ceiling; a Node process can keep
			// several, which is what a page fanning out over /watch needs.
			max: Number(process.env.PG_POOL_MAX ?? (workers ? 4 : 6)),
			// Keeping a client past the pooler's idle timeout is what makes the next
			// request warm; ten seconds meant nearly every page view paid the handshake.
			min: workers ? 0 : 1,
			idleTimeoutMillis: Number(process.env.PG_IDLE_TIMEOUT ?? 60_000),
			// Workers cancel a request that never answers, so a stalled socket has to fail
			// on its own timer instead of holding the page open.
			connectionTimeoutMillis: Number(process.env.PG_CONNECT_TIMEOUT ?? 12_000),
			keepAlive: true,
			// Transaction mode refuses a startup parameter it does not know, and the
			// statement deadline is enforced client-side anyway.
			...(transactionPooler()
				? {}
				: { statement_timeout: Number(process.env.PG_QUERY_TIMEOUT ?? 8_000) }),
			// Client-side guard: a pooler that stops answering must not leave the
			// awaiting request (and every request behind it) pending.
			query_timeout: Number(process.env.PG_QUERY_TIMEOUT ?? 8_000),
			ssl: local || url().includes('sslmode=disable') ? false : { rejectUnauthorized: false }
		});
		// No SET here: the pool hands a freshly connected client straight to the request
		// that triggered the connect, so a statement submitted on `connect` queues ahead of
		// that request's own and, when the pooler stalls, leaves both waiting. Session-mode
		// statement_timeout travels as a startup parameter instead, and the boot warm-up
		// below runs outside any request.
		pool.on('connect', () => {
			console.log('[pg] client connected', Date.now() - connectStarted, 'ms after pool start');
		});
		pool.on('error', (err) => console.error('[pg] idle client error', err.message));
		if (!workers) {
			// Connect once at boot so the first visitor does not pay the handshake, then
			// touch the pool every twenty seconds to keep the pooler's backend assigned.
			void pool.query('select 1').catch(() => {});
			const beat = setInterval(() => {
				void pool?.query('select 1').catch(() => {});
			}, 20_000);
			beat.unref?.();
		}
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

/** A socket that died under us: worth one fresh connection. */
const SOCKET_LOST =
	/socket has been closed|Connection terminated|ECONNRESET|EPIPE|not queryable|ECONNREFUSED|ETIMEDOUT|getaddrinfo|Connection refused/i;

/** A pooler that accepted the socket and then said nothing. */
const STALLED = /timeout exceeded|deadline exceeded/i;

/**
 * Total time one `query()` may spend, retries included. Three blind retries of a
 * four-second deadline is sixteen seconds for a single statement, and a page
 * switch that fans out a handful of them used to take the better part of a
 * minute. A caller now fails inside this budget and serves its fallback.
 */
const QUERY_BUDGET = Number(process.env.PG_QUERY_BUDGET ?? 6_000);
/** PG_TRACE=1 prints every statement, for counting round trips per request. */
const TRACE = process.env.PG_TRACE === '1';

export async function query<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
	const started = Date.now();
	let attempt = 0;
	for (;;) {
		try {
			const pool = getPool();
			const run = () => pool.query(sql, params);
			const res = await withDeadline(onWorkers() ? serialise(pool, run) : run());
			if (TRACE) console.log('[pg]', sql.slice(0, 40).replace(/\s+/g, ' '));
			const spent = Date.now() - started;
			if (spent > 500)
				console.log('[pg] slow query', spent, 'ms', sql.slice(0, 60).replace(/\s+/g, ' '));
			return res.rows as T[];
		} catch (err) {
			const message = err instanceof Error ? err.message : String(err);
			if (!SOCKET_LOST.test(message) && !STALLED.test(message)) throw err;
			// Retrying a stall only multiplies the wait: the pooler is busy, not gone, and
			// the next attempt queues behind the same backlog. Drop the pool so the
			// following request gets a fresh socket, and answer now.
			if (STALLED.test(message)) {
				void dropPool();
				throw err;
			}
			attempt++;
			if (attempt > 2 || Date.now() - started > QUERY_BUDGET) throw err;
			await dropPool();
		}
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

/**
 * A statement that must not be answered from a cache.
 *
 * The Worker reaches Postgres through Hyperdrive, which caches ordinary reads: a
 * session row that was deleted upstream kept being served for a minute after the
 * delete, which is exactly how long a signed-out cookie went on working. An explicit
 * transaction is not cached, so a session lookup runs inside one.
 */
export async function queryFresh<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
	const client = await getPool().connect();
	try {
		await client.query('begin');
		try {
			const res = await client.query(sql, params);
			await client.query('commit');
			return res.rows as T[];
		} catch (err) {
			await client.query('rollback').catch(() => {});
			throw err;
		}
	} finally {
		client.release();
	}
}

export async function ensureSchema(): Promise<void> {
	// One round trip: a cold isolate pays the TLS and pooler handshake once, not four times.
	// Sessions live beside the document rather than inside it: a sign-in has to be durable
	// the moment it answers, and one row per session is a point read instead of a pull of
	// the whole document.
	await query(`
create schema if not exists ${SCHEMA};
create table if not exists ${SCHEMA}.state (
id text primary key,
doc jsonb not null,
version bigint not null default 1,
updated_at timestamptz not null default now()
);
create table if not exists ${SCHEMA}.sessions (
token text primary key,
user_id text not null,
created_at timestamptz not null default now(),
last_seen timestamptz not null default now()
);
create index if not exists sessions_user_idx on ${SCHEMA}.sessions (user_id);
create index if not exists sessions_seen_idx on ${SCHEMA}.sessions (last_seen desc);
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
export async function appendRow(
	list: string,
	row: unknown,
	key: string,
	value: string
): Promise<void> {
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

/** Reads one collection without transferring the whole document. */
export async function loadCollection(
	key: string
): Promise<{ value: unknown; version: number } | null> {
	const rows = await query<{ val: unknown; version: string }>(
		`select doc -> $1::text as val, version from ${SCHEMA}.state where id = 'main'`,
		[key]
	);
	if (!rows.length) return null;
	return { value: rows[0].val ?? null, version: Number(rows[0].version) };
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

/**
 * Rewrites one collection instead of the whole document.
 *
 * The document is a single jsonb row, so a like used to send 20 kB to change one
 * row inside `votes`. `jsonb_set` on the one key keeps the rest of the document
 * where it is: the write is proportional to what changed. Only used when the
 * delta touches exactly one collection and no top-level value, which is the
 * shape of every chat, vote, progress and session write.
 */
export async function writeCollection(
	collection: string,
	rows: unknown[],
	expectedVersion: number
): Promise<number | null> {
	const rowsResult = await query<{ version: string }>(
		`update ${SCHEMA}.state
    set doc = jsonb_set(doc, $1::text[], $2::jsonb, true), version = version + 1, updated_at = now()
  where id = 'main' and version = $3
  returning version`,
		[`{${collection}}`, JSON.stringify(rows), expectedVersion]
	);
	return rowsResult.length ? Number(rowsResult[0].version) : null;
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

/**
 * The schema the document is read from, for cache keys and for the boot log.
 *
 * Two documents answer to the same version key if the name is left out, and a
 * process pointed at the other one poisons the shared cache: the live isolate
 * compares its own version against a number belonging to a different document and
 * either refreshes on every request or never refreshes at all.
 */
export const schemaName = (): string => SCHEMA;

export async function currentVersion(): Promise<number> {
	const rows = await query<{ version: string }>(
		`select version from ${SCHEMA}.state where id = 'main'`
	);
	return rows.length ? Number(rows[0].version) : 0;
}
