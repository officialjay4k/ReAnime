import './isolate-data-dir';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The isolate cache is a speed layer, not the record. A copy that outlived a sign-out
 * kept answering 200 for a cookie another isolate had already revoked, so the entry
 * has to expire and a delete has to win immediately.
 */
let queries = 0;
let rows: { token: string; user_id: string; created_at: Date; last_seen: Date }[] = [];

const run = async (sql: string, params?: unknown[]) => {
        queries++;
        if (/^select token/i.test(sql.trim())) return rows.filter((r) => r.token === params?.[0]);
        if (/^delete from/i.test(sql.trim())) {
                rows = rows.filter((r) => r.token !== params?.[0]);
                return [];
        }
        if (/^insert into/i.test(sql.trim())) {
                rows.push({
                        token: String(params?.[0]),
                        user_id: String(params?.[1]),
                        created_at: new Date(),
                        last_seen: new Date()
                });
                return [];
        }
        return [];
};

// The session read takes the uncached path; both are the same fake here.
vi.mock('$lib/server/pg', () => ({
        pgEnabled: () => true,
        schemaName: () => 'test',
        query: run,
        queryFresh: run
}));

const store = await import('../src/lib/server/session-store');

describe('the session cache', () => {
	beforeEach(() => {
		queries = 0;
		rows = [];
		vi.useRealTimers();
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('asks the table on every read, so a delete cannot be missed', async () => {
		await store.persistSession('tok-hit', 'user-1');
		const before = queries;
		expect((await store.readSession('tok-hit'))?.user_id).toBe('user-1');
		expect((await store.readSession('tok-hit'))?.user_id).toBe('user-1');
		expect(queries - before).toBe(2);
	});

	it('forgets a row the table no longer has', async () => {
		await store.persistSession('tok-dropped', 'user-1');
		rows = [];
		expect(await store.readSession('tok-dropped')).toBeNull();
		expect(store.cachedSession('tok-dropped')).toBeUndefined();
	});

	it('expires the copy so a sign-out elsewhere lands', async () => {
		vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
		await store.persistSession('tok-ttl', 'user-1');
		const before = queries;
		vi.advanceTimersByTime(6_000);
		const row = await store.readSession('tok-ttl');
		expect(queries - before).toBe(1);
		expect(row?.user_id).toBe('user-1');
	});

	it('forgets a token the moment it is deleted', async () => {
		await store.persistSession('tok-gone', 'user-1');
		await store.deleteSession('tok-gone');
		expect(await store.readSession('tok-gone')).toBeNull();
		expect(store.cachedSession('tok-gone')).toBeUndefined();
	});
});

describe('a sign-out that the database cannot confirm', () => {
it('is not undone by the copy in memory', async () => {
const store = await import('../src/lib/server/session-store');
await store.persistSession('tok-revoked', 'user-1');
await store.deleteSession('tok-revoked');
// Now the floor is unreachable: the answer must still be no.
const pg = await import('$lib/server/pg');
const spy = vi.spyOn(pg, 'queryFresh').mockRejectedValue(new Error('pooler gone'));
expect(await store.readSession('tok-revoked')).toBeNull();
spy.mockRestore();
});

it('stands in for a query that failed only while the row is recent', async () => {
vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
const store = await import('../src/lib/server/session-store');
await store.persistSession('tok-grace', 'user-1');
const pg = await import('$lib/server/pg');
const spy = vi.spyOn(pg, 'queryFresh').mockRejectedValue(new Error('pooler gone'));
vi.advanceTimersByTime(30_000);
expect((await store.readSession('tok-grace'))?.user_id).toBe('user-1');
vi.advanceTimersByTime(40_000);
expect(await store.readSession('tok-grace')).toBeNull();
spy.mockRestore();
});
});

describe('the budget', () => {
it('cannot be configured past half a minute', async () => {
const store = await import('../src/lib/server/session-store');
expect(store.SESSION_CACHE_MS).toBeLessThanOrEqual(30_000);
expect(store.SESSION_CACHE_MS).toBeGreaterThan(0);
});

it('stops handing out a copy once its age is spent', async () => {
vi.useFakeTimers({ now: new Date('2026-01-01T00:00:00Z') });
const store = await import('../src/lib/server/session-store');
await store.persistSession('tok-handout', 'user-1');
expect(store.cachedSession('tok-handout')?.user_id).toBe('user-1');
vi.advanceTimersByTime(store.SESSION_CACHE_MS + 1);
expect(store.cachedSession('tok-handout')).toBeUndefined();
});
});
