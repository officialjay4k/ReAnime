import './isolate-data-dir';
import { describe, expect, it, vi } from 'vitest';
import { db } from '../src/lib/server/db';
import { readFileSync } from 'node:fs';
import { call, signup } from './helpers/api';

/**
 * A lease is what makes a heartbeat payable, so minting one for a title the
 * catalogue does not know would let an account accrue watch history, episode
 * counts and XP for shows that do not exist. The endpoint refused nothing: a
 * lease for `nope-nope` episode 999 came back signed, and the payout path only
 * asked the catalogue for a length (unknown, so the 240 s floor).
 */
const lease = (token: string, animeId: string, episodeId = '1') =>
	call(token, '/watch/lease', { method: 'POST', body: { animeId, episodeId } });

const catalogueId = (): string => {
	const catalog = JSON.parse(readFileSync('data/search-catalog.json', 'utf8')) as {
		anime: { anime_id: string }[];
	};
	const id = catalog.anime[0]?.anime_id;
	if (!id) throw new Error('search-catalog.json is empty');
	return id;
};

describe('watch lease issuance', () => {
	it('refuses a title the catalogue does not have', async () => {
		const user = await signup();
		const res = await lease(user.token, 'nope-nope', '999');

		expect(res.status).toBe(404);
		expect(res.body.success).toBe(false);
		expect(res.body.lease).toBeUndefined();
	});

	it('still issues one for a title that exists', async () => {
		const user = await signup();
		const res = await lease(user.token, catalogueId());

		expect(res.status).toBe(200);
		expect(typeof res.body.lease).toBe('string');
	});

	it('needs an anime id before anything else', async () => {
		const user = await signup();
		const res = await lease(user.token, '');

		expect(res.status).toBe(400);
	});

	it('requires an account', async () => {
		const res = await call('', '/watch/lease', {
			method: 'POST',
			body: { animeId: catalogueId() }
		});

		expect(res.status).toBe(401);
	});

	it('keeps saving progress for an unknown title without paying it', async () => {
		const user = await signup();
		const res = await call(user.token, '/watch/progress', {
			method: 'POST',
			body: { animeId: 'nope-nope', episodeId: '999', currentTime: 9999, duration: 9999 }
		});

		expect(res.status).toBe(200);
		expect(res.body.xp).toBe(0);
		expect(res.body.verified).toBe(false);
	});

	it('pays watch credits once per episode minute, never for a rewatch', async () => {
		const user = await signup();
		const animeId = catalogueId();
		const me = () => {
			const session = db().sessions.find((row) => row.token === user.token);
			return db().users.find((row) => row.id === session?.user_id)!;
		};
		const baseSelenite = me().selenite;
		const baseShards = me().shards?.total ?? 0;
		vi.useFakeTimers();
		try {
			let now = Date.now();
			vi.setSystemTime(now);
			const leased = await lease(user.token, animeId, '1');
			const leaseToken = leased.body.lease as string;
			expect(typeof leaseToken).toBe('string');
			const beat = (currentTime: number) => {
				now += 10_000;
				vi.setSystemTime(now);
				return call(user.token, '/watch/progress', {
					method: 'POST',
					body: { animeId, episodeId: '1', currentTime, duration: 1440, lease: leaseToken }
				});
			};
			// First watch of minute 0: enough verified wall-clock near position 5s.
			for (let i = 0; i < 4; i++) await beat(5);
			expect(me().selenite - baseSelenite).toBeCloseTo(0.3333, 3);
			expect((me().shards?.total ?? 0) - baseShards).toBe(50);
			// Rewatching the same minute earns nothing, however long it runs.
			for (let i = 0; i < 4; i++) await beat(5);
			expect(me().selenite - baseSelenite).toBeCloseTo(0.3333, 3);
			expect((me().shards?.total ?? 0) - baseShards).toBe(50);
			// A genuinely unwatched minute (position 65s) pays exactly once more.
			for (let i = 0; i < 4; i++) await beat(65);
			expect(me().selenite - baseSelenite).toBeCloseTo(0.6666, 3);
			expect((me().shards?.total ?? 0) - baseShards).toBe(100);
		} finally {
			vi.useRealTimers();
		}
	});
});
