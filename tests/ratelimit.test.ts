import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
	POLICIES,
	addressOf,
	countHits,
	forgive,
	policyFor,
	recordHit,
	take
} from '../src/lib/server/ratelimit';

describe('sliding window', () => {
	beforeEach(() => {
		vi.useRealTimers();
	});

	it('allows the limit then refuses with a wait', () => {
		const key = `k-${Math.random()}`;
		for (let i = 0; i < 3; i++) expect(take(key, 3, 60_000).ok).toBe(true);
		const refused = take(key, 3, 60_000);
		expect(refused.ok).toBe(false);
		expect(refused.remaining).toBe(0);
		expect(refused.retryAfterSecs).toBeGreaterThan(0);
		expect(refused.retryAfterSecs).toBeLessThanOrEqual(60);
	});

	it('reports what is left', () => {
		const key = `k-${Math.random()}`;
		expect(take(key, 5, 60_000).remaining).toBe(4);
		expect(take(key, 5, 60_000).remaining).toBe(3);
	});

	it('keeps separate keys separate', () => {
		const a = `a-${Math.random()}`;
		const b = `b-${Math.random()}`;
		expect(take(a, 1, 60_000).ok).toBe(true);
		expect(take(a, 1, 60_000).ok).toBe(false);
		expect(take(b, 1, 60_000).ok).toBe(true);
	});

	it('frees the window when it elapses', () => {
		vi.useFakeTimers();
		const key = `t-${Math.random()}`;
		expect(take(key, 1, 1000).ok).toBe(true);
		expect(take(key, 1, 1000).ok).toBe(false);
		vi.advanceTimersByTime(1500);
		expect(take(key, 1, 1000).ok).toBe(true);
		vi.useRealTimers();
	});
});

describe('policies', () => {
	it('covers the write paths that can flood someone', () => {
		const scopes = new Set(POLICIES.map(([, , policy]) => policy.scope));
		for (const scope of [
			'post',
			'comment',
			'chat',
			'message',
			'friend-add',
			'party-create',
			'ticket',
			'progress'
		]) {
			expect(scopes.has(scope), scope).toBe(true);
		}
	});

	it('matches method and path, and nothing else', () => {
		expect(policyFor('POST', '/community/posts')?.scope).toBe('post');
		expect(policyFor('GET', '/community/posts')).toBeNull();
		expect(policyFor('POST', '/community/posts/abc/vote')?.scope).toBe('vote');
		expect(policyFor('GET', '/home')).toBeNull();
	});

	it('counts writes per account and search per address', () => {
		expect(policyFor('POST', '/messages/send')?.per).toBe('user');
		expect(policyFor('GET', '/search')?.per).toBe('ip');
	});
});

describe('address', () => {
	const req = (headers: Record<string, string>) =>
		new Request('http://x/api/v1/search', { headers });

	it('prefers the Cloudflare address, which cannot be forged through it', () => {
		expect(addressOf(req({ 'cf-connecting-ip': '9.9.9.9', 'x-forwarded-for': '1.1.1.1' }))).toBe(
			'9.9.9.9'
		);
	});

	it('ignores a raw x-forwarded-for unless a proxy is trusted', () => {
		delete process.env.TRUST_PROXY;
		expect(addressOf(req({ 'x-forwarded-for': '1.1.1.1' }))).toBe('local');
		process.env.TRUST_PROXY = '1';
		expect(addressOf(req({ 'x-forwarded-for': '1.1.1.1, 2.2.2.2' }))).toBe('1.1.1.1');
		delete process.env.TRUST_PROXY;
	});
});

describe('failure-only windows', () => {
	it('counts what was recorded and nothing before that', () => {
		const key = `t-${Math.random()}`;
		expect(countHits(key, 60_000)).toBe(0);
		expect(recordHit(key, 60_000)).toBe(1);
		expect(recordHit(key, 60_000)).toBe(2);
		expect(countHits(key, 60_000)).toBe(2);
	});

	it('forgets a window once the caller proves itself', () => {
		const key = `t-${Math.random()}`;
		recordHit(key, 60_000);
		recordHit(key, 60_000);
		forgive(key);
		expect(countHits(key, 60_000)).toBe(0);
	});

	it('drops hits that fell out of the window', () => {
		const key = `t-${Math.random()}`;
		const at = 1_000_000;
		recordHit(key, 1_000, at);
		expect(countHits(key, 1_000, at + 500)).toBe(1);
		expect(countHits(key, 1_000, at + 1_500)).toBe(0);
	});
});
