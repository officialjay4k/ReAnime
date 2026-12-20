import { describe, expect, it } from 'vitest';
import {
	WATCH_RULES,
	creditBeat,
	freeze,
	frozen,
	issueLease,
	leaseKey,
	newSession,
	payoutReady,
	verifyLease
} from '../src/lib/server/watch-guard';

describe('watch lease', () => {
	it('round-trips claims for the account and episode it was issued for', () => {
		const { lease, claims } = issueLease('u1', 'a1', '3');
		const back = verifyLease(lease);
		expect(back?.sub).toBe('u1');
		expect(back?.anime).toBe('a1');
		expect(back?.episode).toBe('3');
		expect(back?.nonce).toBe(claims.nonce);
	});

	it('rejects a tampered payload', () => {
		const { lease } = issueLease('u1', 'a1', '3');
		const [payload, signature] = lease.split('.');
		const forged = Buffer.from(
			JSON.stringify({ ...JSON.parse(Buffer.from(payload, 'base64url').toString()), sub: 'u2' })
		).toString('base64url');
		expect(verifyLease(`${forged}.${signature}`)).toBeNull();
	});

	it('rejects a lease past its expiry and anything that is not a lease', () => {
		const { lease, claims } = issueLease('u1', 'a1', '1');
		expect(verifyLease(lease, (claims.exp + 1) * 1000)).toBeNull();
		expect(verifyLease('')).toBeNull();
		expect(verifyLease(undefined)).toBeNull();
		expect(verifyLease('nonsense')).toBeNull();
	});

	it('keys a session by account, anime and episode', () => {
		expect(leaseKey('u1', 'a1', '3')).toBe('u1|a1|3');
	});
});

describe('accounted watch time', () => {
	const start = Date.parse('2026-01-01T00:00:00Z');
	const sessionAt = () => newSession(issueLease('u1', 'a1', '1', start).claims, start);

	it('credits the gap between beats', () => {
		const first = creditBeat(sessionAt(), start + 30_000);
		expect(first.credited).toBe(30);
		const second = creditBeat(first.session, start + 60_000);
		expect(second.credited).toBe(30);
		expect(second.session.seconds).toBe(60);
	});

	it('does not credit the same seconds twice when a beat is replayed', () => {
		const first = creditBeat(sessionAt(), start + 30_000);
		const replay = creditBeat(first.session, start + 30_500);
		expect(replay.credited).toBe(0);
		expect(replay.session.seconds).toBe(30);
	});

	it('caps a long gap so a closed tab cannot bank time', () => {
		const beat = creditBeat(sessionAt(), start + 10 * 60_000);
		expect(beat.credited).toBe(WATCH_RULES.beatMaxGapSecs);
	});

	it('counts each minute once', () => {
		let session = sessionAt();
		let now = start;
		for (let i = 0; i < 6; i++) {
			now += 30_000;
			session = creditBeat(session, now).session;
		}
		expect(session.seconds).toBe(180);
		expect(session.minutes).toHaveLength(3);
	});

	it('stops crediting once the lease has expired', () => {
		const session = { ...sessionAt(), lease_expires_at: new Date(start).toISOString() };
		const beat = creditBeat(session, start + 30_000);
		expect(beat.credited).toBe(0);
	});
});

describe('payout readiness', () => {
	const session = (seconds: number) => ({
		...newSession(issueLease('u1', 'a1', '1').claims),
		seconds
	});

	it('needs the floor even when the episode length is unknown', () => {
		expect(payoutReady(session(60))).toBe(false);
		expect(payoutReady(session(WATCH_RULES.minAccountedSecs))).toBe(true);
	});

	it('needs half of a known episode', () => {
		expect(payoutReady(session(600), 1440)).toBe(false);
		expect(payoutReady(session(720), 1440)).toBe(true);
	});
});

describe('soft freeze', () => {
	it('pauses payouts without touching the account, then lapses', () => {
		const user: { trust?: Record<string, unknown> } = {};
		const now = Date.parse('2026-01-01T00:00:00Z');
		expect(frozen(user, now)).toBe(false);
		freeze(user, 'too fast', now);
		expect(frozen(user, now)).toBe(true);
		expect(frozen(user, now + (WATCH_RULES.freezeHours + 1) * 3_600_000)).toBe(false);
		expect(user.trust?.reason).toBe('too fast');
	});
});
