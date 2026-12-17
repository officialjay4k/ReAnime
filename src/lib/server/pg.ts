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

const url = process.env.DATABASE_URL;
const SCHEMA = process.env.PG_SCHEMA ?? 'cloudhub';

let pool: Pool | null = null;

export const pgEnabled = (): boolean => Boolean(url);

// pg-connection-string reads sslmode=require as verify-full, which rejects the
// pooler's chain; drop it and set ssl explicitly below.
function connectionString(): string {
if (!url) return '';
const parsed = new URL(url);
parsed.searchParams.delete('sslmode');
return parsed.toString();
}

function getPool(): Pool {
if (!pool) {
pool = new Pool({
connectionString: connectionString(),
max: Number(process.env.PG_POOL_MAX ?? 5),
idleTimeoutMillis: 10_000,
ssl: url?.includes('sslmode=disable') ? false : { rejectUnauthorized: false }
});
pool.on('error', (err) => console.error('[pg] idle client error', err.message));
}
return pool;
}

export async function query<T = unknown>(sql: string, params: unknown[] = []): Promise<T[]> {
const res = await getPool().query(sql, params);
return res.rows as T[];
}

export async function ensureSchema(): Promise<void> {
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
