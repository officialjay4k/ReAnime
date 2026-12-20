import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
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
});
