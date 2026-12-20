import { beforeEach, describe, expect, it } from 'vitest';
import {
	MAX_PAGE,
	IDEMPOTENCY_WINDOW_MS,
	checkIdempotency,
	coalescingCounter,
	fingerprint,
	pageLimit,
	pageOffset,
	rememberIdempotency,
	resetIdempotency
} from '$lib/server/api-limits';
import { publicUser } from '$lib/server/db';

/**
 * These are the cheap-to-write, expensive-to-ignore rules: an unbounded page size
 * is an egress bill and a scraping hole, and a retried write that lands twice is a
 * duplicate comment nobody can delete.
 */

describe('page sizes', () => {
	it('never returns more than a page, whatever is asked for', () => {
		expect(pageLimit('10000')).toBe(MAX_PAGE);
		expect(pageLimit('101')).toBe(MAX_PAGE);
		expect(pageLimit('20')).toBe(20);
		expect(pageLimit('5')).toBe(5);
	});
	it('honours the page size the search grid asks for', () => {
		// The grid asks for 36 and advances the offset by 36. A ceiling below
		// that rendered 20 rows per page and skipped the other 16.
		expect(pageLimit('36')).toBe(36);
	});

	it('falls back when the value is missing or nonsense', () => {
		expect(pageLimit(null, 12)).toBe(12);
		expect(pageLimit('abc', 12)).toBe(12);
		expect(pageLimit('0', 12)).toBe(12);
		expect(pageLimit('-4', 12)).toBe(12);
		expect(pageLimit('', 12)).toBe(12);
	});

	it('rounds a fractional limit down rather than up', () => {
		expect(pageLimit('7.9')).toBe(7);
	});

	it('clamps an offset and refuses a negative one', () => {
		expect(pageOffset('0')).toBe(0);
		expect(pageOffset(null)).toBe(0);
		expect(pageOffset('-10')).toBe(0);
		expect(pageOffset('50')).toBe(50);
		expect(pageOffset('999999999')).toBe(10_000);
	});
});

describe('idempotent writes', () => {
	beforeEach(() => resetIdempotency());

	it('replays the first answer for a repeated key and payload', () => {
		const print = fingerprint('POST', '/comments', '{"body":"hi"}');
		expect(checkIdempotency('k1', print).kind).toBe('none');
		rememberIdempotency('k1', print, {
			status: 201,
			body: '{"id":"c1"}',
			contentType: 'application/json'
		});
		const again = checkIdempotency('k1', print);
		expect(again.kind).toBe('replay');
		if (again.kind === 'replay') {
			expect(again.response.status).toBe(201);
			expect(again.response.body).toBe('{"id":"c1"}');
		}
	});

	it('treats the same key with a different payload as a conflict', () => {
		const print = fingerprint('POST', '/comments', '{"body":"hi"}');
		rememberIdempotency('k2', print, { status: 201, body: '{}', contentType: 'application/json' });
		const other = fingerprint('POST', '/comments', '{"body":"different"}');
		expect(checkIdempotency('k2', other).kind).toBe('conflict');
	});

	it('forgets a key once the window has passed', () => {
		const print = fingerprint('POST', '/comments', '{"body":"hi"}');
		rememberIdempotency(
			'k3',
			print,
			{ status: 201, body: '{}', contentType: 'application/json' },
			1_000
		);
		expect(checkIdempotency('k3', print, 1_000 + IDEMPOTENCY_WINDOW_MS - 1).kind).toBe('replay');
		expect(checkIdempotency('k3', print, 1_000 + IDEMPOTENCY_WINDOW_MS + 1).kind).toBe('none');
	});

	it('separates keys, so two callers do not share an answer', () => {
		const print = fingerprint('POST', '/comments', '{"body":"hi"}');
		rememberIdempotency('a', print, {
			status: 201,
			body: '{"id":"a"}',
			contentType: 'application/json'
		});
		expect(checkIdempotency('b', print).kind).toBe('none');
	});
});

describe('coalesced counters', () => {
	it('adds up bumps and hands them over once', () => {
		const counter = coalescingCounter(60_000);
		counter.bump('view:anime:1');
		counter.bump('view:anime:1');
		counter.bump('view:anime:2');
		expect(counter.pending()).toEqual({ 'view:anime:1': 2, 'view:anime:2': 1 });
		expect(counter.take()).toEqual({ 'view:anime:1': 2, 'view:anime:2': 1 });
		// Taken deltas are gone: a second flush must not write them again.
		expect(counter.take()).toEqual({});
	});
});

describe('public projections', () => {
	it('never exposes a password hash, session or email on a public user', () => {
		const user = {
			id: 'u1',
			username: 'someone',
			display_name: 'Someone',
			email: 'someone@example.com',
			password_hash: 'scrypt$deadbeef',
			verify_token: 'tok',
			reset_token: 'reset',
			xp: 10,
			level: 1,
			created_at: '2026-01-01T00:00:00Z'
		} as never;
		const view = publicUser(user) as Record<string, unknown>;
		for (const forbidden of ['email', 'password_hash', 'verify_token', 'reset_token']) {
			expect(view).not.toHaveProperty(forbidden);
		}
		expect(JSON.stringify(view)).not.toContain('someone@example.com');
		expect(JSON.stringify(view)).not.toContain('scrypt$');
	});
});
