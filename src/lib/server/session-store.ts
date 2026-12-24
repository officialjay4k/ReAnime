/**
 * Sessions as their own rows.
 *
 * A sign-in used to be one array element inside the shared document, and that is
 * what logged people out: the row only became durable when some later whole-document
 * write happened to include it, another isolate could overwrite it with a copy that
 * predated the sign-in, and a reader whose request landed on an isolate without the
 * row had no way back once Redis stopped answering.
 *
 * One row per session fixes all three. `insert ... on conflict do nothing` is
 * idempotent, a lookup is an indexed point read instead of a thirty-kilobyte pull,
 * a sign-out is a delete no stale copy can undo, and `last_seen` gives presence --
 * which the online counter needs anyway.
 */
import { pgEnabled, schemaName, query, queryFresh } from '$lib/server/pg';

export interface SessionRow {
	token: string;
	user_id: string;
	created_at: string;
	last_seen: string;
}

const ON = '10 minutes';

/**
 * Rows this isolate has already read or written, so a page's fan-out pays once.
 *
 * An isolate outlives the request that filled this map, so a copy kept forever made a
 * sign-out local: the isolate that handled it dropped its row, every other isolate kept
 * answering 200 for a cookie nobody could revoke until it was recycled. Five seconds is
 * short enough that a sign-out reaches the next request a person makes, and on the hot
 * path the cache still costs nothing.
 */
/**
 * How long an entry may answer, clamped so no environment can turn it into an hour.
 *
 * Production had this at a value that outlived a sign-out by minutes: the row was gone,
 * the cache was not, and every request in that isolate kept answering with the deleted
 * member. A tuning knob is fine; a knob that can disable revocation is not.
 */
const budget = (raw: string | undefined, fallback: number, ceiling: number): number => {
	const value = Number(raw ?? fallback);
	if (!Number.isFinite(value) || value <= 0) return fallback;
	return Math.min(value, ceiling);
};

export const SESSION_CACHE_MS = budget(process.env.SESSION_CACHE_MS, 5_000, 30_000);

/** How long a row this isolate already resolved may stand in for a query that failed. */
const FALLBACK_MS = budget(process.env.SESSION_FALLBACK_MS, 60_000, 120_000);

const cache = new Map<string, { row: SessionRow; at: number }>();

/** Session read counters for the diagnostics page; a mutable object keeps lint quiet. */
export const sessionReads = { queries: 0, hits: 0, misses: 0, errors: 0, lastAt: 0, lastError: '' };

/**
 * Tokens this isolate watched go away. A delete must not be undoable by a copy of the
 * row that is still in memory, so the answer is remembered here as firmly as the row.
 */
const revoked = new Set<string>();

const rememberRevoked = (token: string): void => {
	if (revoked.size > 5_000) revoked.clear();
	revoked.add(token);
};

const fresh = (hit: { row: SessionRow; at: number } | undefined): SessionRow | null =>
	hit && Date.now() - hit.at < SESSION_CACHE_MS ? hit.row : null;
const touched = new Map<string, number>();
const TOUCH_INTERVAL = 60_000;

export const sessionsInPostgres = (): boolean => pgEnabled();

const table = (): string => `${schemaName()}.sessions`;

export async function ensureSessionTable(): Promise<void> {
	await query(`
create table if not exists ${table()} (
  token text primary key,
  user_id text not null,
  created_at timestamptz not null default now(),
  last_seen timestamptz not null default now()
);
create index if not exists sessions_user_idx on ${table()} (user_id);
create index if not exists sessions_seen_idx on ${table()} (last_seen desc);
`);
}

const iso = (value: unknown): string => {
	const at = value instanceof Date ? value : new Date(String(value ?? ''));
	return Number.isFinite(at.getTime()) ? at.toISOString() : new Date().toISOString();
};

/**
 * Writes the row and does not answer until the database has it.
 *
 * `skipped` means no Postgres is configured and the document is the only store;
 * `failed` means the database has it not, which the sign-in must not paper over.
 */
export type SessionWrite = 'written' | 'skipped' | 'failed';

export async function persistSession(
        token: string,
        userId: string,
        createdAt?: string
): Promise<SessionWrite> {
	const row: SessionRow = {
		token,
		user_id: userId,
		created_at: createdAt ?? new Date().toISOString(),
		last_seen: new Date().toISOString()
	};
	cache.set(token, { row, at: Date.now() });
	if (!pgEnabled()) return 'skipped';
	try {
		await query(
			`insert into ${table()} (token, user_id, created_at, last_seen)
			 values ($1, $2, $3, now())
			 on conflict (token) do update set user_id = excluded.user_id`,
			[token, userId, row.created_at]
		);
		return 'written';
	} catch (err) {
		console.error('[session] write failed:', (err as Error).message);
		cache.delete(token);
		return 'failed';
	}
}

export async function readSession(token: string): Promise<SessionRow | null> {
	if (!token) return null;
	if (revoked.has(token)) {
		cache.delete(token);
		return null;
	}
	if (!pgEnabled()) return null;
	// The row is asked for on every request that carries a cookie. Answering from the
	// copy in memory is faster by a few milliseconds and wrong by a lot: a delete lands
	// in the table, and the copy that says otherwise can outlive it by a whole isolate's
	// lifetime. The copy is kept for the one case it is good for -- a query that failed.
	sessionReads.queries++;
	try {
		const rows = await queryFresh<{ token: string; user_id: string; created_at: unknown; last_seen: unknown }>(
			`select token, user_id, created_at, last_seen from ${table()} where token = $1`,
			[token]
		);
		if (!rows.length) {
			sessionReads.misses++;
			sessionReads.lastAt = Date.now();
			cache.delete(token);
			return null;
		}
		const row: SessionRow = {
			token: rows[0].token,
			user_id: rows[0].user_id,
			created_at: iso(rows[0].created_at),
			last_seen: iso(rows[0].last_seen)
		};
		sessionReads.hits++;
		sessionReads.lastAt = Date.now();
		cache.set(token, { row, at: Date.now() });
		return row;
	} catch (err) {
		sessionReads.errors++;
		sessionReads.lastError = (err as Error).message;
		console.error('[session] read failed:', (err as Error).message);
		// The row is the answer, but refusing a cookie this isolate resolved a minute ago
		// because the pooler blinked is how a member gets logged out mid-page. The grace is
		// bounded: an unbounded one turns a deleted session into a permanent one.
		const last = cache.get(token);
		if (last && Date.now() - last.at < FALLBACK_MS && !revoked.has(token)) return last.row;
		return null;
	}
}

/** Presence: one update a minute per session, which is what "online" reads. */
export async function touchSession(token: string): Promise<void> {
	if (!token || !pgEnabled()) return;
	const last = touched.get(token) ?? 0;
	if (Date.now() - last < TOUCH_INTERVAL) return;
	touched.set(token, Date.now());
	try {
		await query(`update ${table()} set last_seen = now() where token = $1`, [token]);
	} catch (err) {
		console.error('[session] heartbeat failed:', (err as Error).message);
	}
}

export async function deleteSession(token: string): Promise<void> {
	cache.delete(token);
	touched.delete(token);
	rememberRevoked(token);
	if (!pgEnabled()) return;
	try {
		await query(`delete from ${table()} where token = $1`, [token]);
	} catch (err) {
		console.error('[session] delete failed:', (err as Error).message);
	}
}

/** Sessions seen inside the window, counted by member. */
export async function onlineMembers(): Promise<number | null> {
	if (!pgEnabled()) return null;
	try {
		const rows = await query<{ online: string }>(
			`select count(distinct user_id)::text as online from ${table()} where last_seen > now() - interval '${ON}'`
		);
		return Number(rows[0]?.online ?? 0);
	} catch (err) {
		console.error('[session] presence count failed:', (err as Error).message);
		return null;
	}
}

/** The member ids with a session seen inside the window, for per-friend presence. */
export async function onlineUserIds(): Promise<Set<string> | null> {
        if (!pgEnabled()) return null;
        try {
                const rows = await query<{ user_id: string }>(
                        `select distinct user_id::text as user_id from ${table()} where last_seen > now() - interval '${ON}'`
                );
                return new Set(rows.map((r) => r.user_id));
        } catch (err) {
                console.error('[session] presence set failed:', (err as Error).message);
                return null;
        }
}

/** Drops this isolate's copy of a session another one revoked. */
export const forgetSession = (token: string): void => {
	cache.delete(token);
	touched.delete(token);
	rememberRevoked(token);
};

/**
 * The row this isolate resolved, if it resolved it recently enough to answer with.
 *
 * The age check belongs here and not only in `readSession`: `currentUser` asks this
 * function directly, so a copy handed out without checking its age is a copy that
 * outlives every delete.
 */
export const cachedSession = (token: string): SessionRow | undefined => fresh(cache.get(token)) ?? undefined;

/** How long ago this isolate last resolved the token, which is what expires it. */
export const cachedSessionAge = (token: string): number | null => {
	const hit = cache.get(token);
	return hit ? Date.now() - hit.at : null;
};

/** Which database and schema this isolate is actually talking to, for /diag. */
export async function sessionIdentity(): Promise<string | null> {
	if (!pgEnabled()) return null;
	try {
		const rows = await query<{ db: string; schema: string }>('select current_database() as db, current_schema() as schema');
		return rows.length ? `${rows[0].db}/${rows[0].schema}` : null;
	} catch {
		return null;
	}
}

/** How many rows this isolate can see for one token, asked at the same moment it answers. */
export async function sessionRowCount(token: string): Promise<number | null> {
	if (!pgEnabled()) return null;
	try {
		const rows = await queryFresh<{ n: string }>(`select count(*)::text as n from ${table()} where token = $1`, [token]);
		return rows.length ? Number(rows[0].n) : null;
	} catch {
		return null;
	}
}
