import { describe, expect, it } from 'vitest';
import { WATCH_RULES, freeze, frozen, strike } from '../src/lib/server/watch-guard';

/**
 * Strikes belong to the account.
 *
 * They used to live on the watch session, and a session id is derived from
 * `user|anime|episode`: a tab farm that alternates episodes got a fresh counter
 * every time and never reached the limit, so the freeze never fired.
 */
describe('concurrent-session strikes', () => {
	const at = Date.parse('2026-12-20T10:00:00Z');

	it('accumulates across episodes on one account', () => {
		const user: { trust?: Record<string, unknown> | null } = {};
		const counts = Array.from(
			{ length: WATCH_RULES.maxConcurrentStrikes },
			(_, i) => strike(user, at + i * 1_000).strikes
		);

		expect(counts).toEqual([1, 2, WATCH_RULES.maxConcurrentStrikes]);
		expect(strike(user, at + 3_000).frozen).toBe(true);
	});

	it('forgets a strike after an hour', () => {
		const user: { trust?: Record<string, unknown> | null } = {};
		strike(user, at);
		strike(user, at + 1_000);

		const later = strike(user, at + 3_700_000);
		expect(later.strikes).toBe(1);
		expect(later.frozen).toBe(false);
	});

	it('freezes the account for the window the rule names', () => {
		const user: { trust?: Record<string, unknown> | null } = {};
		for (let i = 0; i < WATCH_RULES.maxConcurrentStrikes; i++) strike(user, at + i);
		freeze(user, 'Two episodes playing at once', at);

		expect(frozen(user, at + 1_000)).toBe(true);
		expect(frozen(user, at + WATCH_RULES.freezeHours * 3_600_000 + 1)).toBe(false);
	});
});
