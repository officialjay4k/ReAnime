/**
 * Durable backing for the JSON store.
 *
 * The whole document lives in one `jsonb` row, which keeps the existing
 * `db()` / `save()` API synchronous: `save()` schedules a write and `flush()`
 * (called from `hooks.server.ts`) awaits it before the response is sent.
 *
 * The transport is PostgREST over HTTPS rather than a TCP connection. A Worker
 * socket belongs to the request that opened it, and the pooler closed long-lived
 * ones mid-statement ("Connection terminated unexpectedly"), so writes were lost
 * while reads looked healthy. HTTPS has neither problem and answers in tens of
 * milliseconds.
 */

interface Config {
	url: string;
	key: string;
	table: string;
}

let config: Config | null = null;

const fromEnv = (): Config | null => {
	const url = process.env.SUPABASE_URL;
	const key = process.env.SUPABASE_SERVICE_KEY;
	if (!url || !key) return null;
	return { url: url.replace(/\/+$/, ''), key, table: process.env.SUPABASE_TABLE ?? 'state' };
};

/** The request hook hands the binding over per request; the module keeps a copy. */
export const setDatabaseUrl = (next: string | null): void => {
	if (next) process.env.SUPABASE_URL = next;
};

export const setSchema = (name?: string): void => {
	if (name) process.env.SUPABASE_TABLE = name;
};

export const setSupabase = (url?: string, key?: string): void => {
	if (url) process.env.SUPABASE_URL = url;
	if (key) process.env.SUPABASE_SERVICE_KEY = key;
	config = fromEnv();
};

const cfg = (): Config | null => (config ??= fromEnv());

export const pgEnabled = (): boolean => Boolean(cfg());

export const closePool = async (): Promise<void> => {};

const headers = (c: Config, extra: Record<string, string> = {}): Record<string, string> => ({
	apikey: c.key,
	authorization: `Bearer ${c.key}`,
	'content-type': 'application/json',
	...extra
});

const rest = (c: Config, path: string): string => `${c.url}/rest/v1/${c.table}${path}`;

async function request<T>(c: Config, path: string, init: RequestInit = {}): Promise<T[]> {
	const res = await fetch(rest(c, path), {
		...init,
		headers: headers(c, (init.headers as Record<string, string>) ?? {})
	});
	if (!res.ok)
		throw new Error(`[store] ${init.method ?? 'GET'} ${path} -> ${res.status} ${await res.text()}`);
	const text = await res.text();
	return (text ? JSON.parse(text) : []) as T[];
}

export async function ensureSchema(): Promise<void> {}

export async function loadDoc<T>(): Promise<{ doc: T; version: number } | null> {
	const c = cfg();
	if (!c) return null;
	const rows = await request<{ doc: T; version: string }>(c, '?id=eq.main&select=doc,version');
	if (!rows.length) return null;
	return { doc: rows[0].doc, version: Number(rows[0].version) };
}

/** Returns the new version, or null when another writer got there first. */
export async function writeDoc(doc: unknown, expectedVersion: number): Promise<number | null> {
	const c = cfg();
	if (!c) return null;
	const rows = await request<{ version: string }>(c, `?id=eq.main&version=eq.${Number(expectedVersion)}`, {
		method: 'PATCH',
		headers: { prefer: 'return=representation' },
		body: JSON.stringify({
			doc,
			version: Number(expectedVersion) + 1,
			updated_at: new Date().toISOString()
		})
	});
	return rows.length ? Number(rows[0].version) : null;
}

export async function insertDoc(doc: unknown): Promise<number> {
	const c = cfg();
	if (!c) return 1;
	const rows = await request<{ version: string }>(c, '', {
		method: 'POST',
		headers: { prefer: 'return=representation,resolution=ignore-duplicates' },
		body: JSON.stringify({ id: 'main', doc, version: 1 })
	});
	return rows.length ? Number(rows[0].version) : 1;
}

export async function currentVersion(): Promise<number> {
	const c = cfg();
	if (!c) return 0;
	const rows = await request<{ version: string }>(c, '?id=eq.main&select=version');
	return rows.length ? Number(rows[0].version) : 0;
}

/**
 * One account, read straight out of the committed document.
 *
 * The in-memory copy can predate a signup by a few seconds, and a stale copy
 * rejects a password that was just set, so sign-in falls back to this.
 */
export async function findUser(identifier: string): Promise<Record<string, any> | null> {
	const c = cfg();
	if (!c) return null;
	const needle = identifier.toLowerCase();
	const rows = await request<{ doc: { users?: Record<string, any>[] } }>(c, '?id=eq.main&select=doc');
	const users = rows.length ? (rows[0].doc?.users ?? []) : [];
	return (
		users.find(
			(u) =>
				String(u.email ?? '').toLowerCase() === needle ||
				String(u.username ?? '').toLowerCase() === needle
		) ?? null
	);
}
