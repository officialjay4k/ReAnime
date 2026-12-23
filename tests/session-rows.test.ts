import './isolate-data-dir';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

/**
 * The session row is the reason a sign-in survives, so the ordering matters more
 * than the SQL: a write that is not awaited is a sign-in that can vanish with the
 * response. These tests pin the order and the failure behaviour.
 */

type Call = { sql: string; params: unknown[] };
const calls: Call[] = [];
let answer: (sql: string) => unknown[] = () => [];
let hold: Promise<void> | null = null;

vi.mock('$lib/server/pg', () => {
        const answerSql = async (sql: string, params: unknown[] = []) => {
                calls.push({ sql, params });
                if (hold) await hold;
                return answer(sql);
        };
        return {
                pgEnabled: () => true,
                schemaName: () => 'test',
                query: answerSql,
                queryFresh: answerSql
        };
});

const store = await import('../src/lib/server/session-store');

beforeEach(() => {
	calls.length = 0;
	hold = null;
	answer = () => [];
});

afterEach(() => {
	vi.useRealTimers();
});

describe('a session row', () => {
	it('does not answer until the insert has landed', async () => {
		let released = false;
		hold = new Promise((resolve) => {
			setTimeout(() => {
				released = true;
				resolve();
			}, 30);
		});
		const done = store.persistSession('token-a', 'user-1');
		await new Promise((r) => setTimeout(r, 5));
		expect(released).toBe(false);
		await done;
		expect(released).toBe(true);
		expect(calls.some((c) => /insert into/i.test(c.sql))).toBe(true);
	});

	it('is idempotent, so a retried sign-in does not fail', async () => {
		await store.persistSession('token-b', 'user-1');
		await store.persistSession('token-b', 'user-1');
		const inserts = calls.filter((c) => /insert into/i.test(c.sql));
		expect(inserts).toHaveLength(2);
		expect(inserts.every((c) => /on conflict/i.test(c.sql))).toBe(true);
	});

	it('is found by an isolate that never saw the sign-in', async () => {
		// This is the case that logged people out: another worker has the cookie but
		// nothing in memory, and the row is the only thing that can answer it.
		answer = (sql) =>
			/select token/i.test(sql)
				? [{ token: 'token-c', user_id: 'user-1', created_at: new Date(), last_seen: new Date() }]
				: [];
		const row = await store.readSession('token-c');
		expect(row?.user_id).toBe('user-1');
	});

	it('answers nothing for a token with no row', async () => {
		answer = () => [];
		expect(await store.readSession('token-missing')).toBeNull();
	});

	it('reports a refused write and forgets the row nobody can resolve', async () => {
		answer = (sql) => {
			if (/insert into/i.test(sql)) throw new Error('connection refused');
			return [];
		};
		const warned = vi.spyOn(console, 'error').mockImplementation(() => {});
		const wrote = await store.persistSession('token-d', 'user-1');
		expect(wrote).toBe('failed');
		// A cached row would let this isolate accept a cookie the database never got,
		// which is the asymmetry that looked signed in until the next request.
		expect(store.cachedSession('token-d')).toBeUndefined();
		warned.mockRestore();
	});

	it('waits for the delete before it reports the sign-out done', async () => {
		let deleted = false;
		answer = (sql) => {
			if (/delete from/i.test(sql)) deleted = true;
			return [];
		};
		await store.deleteSession('token-e');
		expect(deleted).toBe(true);
		expect(store.cachedSession('token-e')).toBeUndefined();
	});

	it('counts one member per person, not per session', async () => {
		answer = (sql) => (/count\(distinct user_id\)/i.test(sql) ? [{ online: '3' }] : []);
		expect(await store.onlineMembers()).toBe(3);
		const count = calls.find((c) => /count\(distinct user_id\)/i.test(c.sql));
		expect(count?.sql).toMatch(/last_seen >/);
	});
});
