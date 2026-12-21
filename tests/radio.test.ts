import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { radio, __resetRelay } from '$lib/server/radio';
import { call } from './helpers/api';

/**
 * The chat dock polls /radio every 20 seconds and draws a player only when the
 * station has a track. The endpoint did not exist, so every poll 404'd and the
 * dock was permanently silent; an empty station must still answer, with
 * `now: null`, rather than look like a broken request.
 */
describe('radio station', () => {
	it('answers an empty station instead of 404', async () => {
		// With no member requests and the relay unreachable the station is empty;
		// that must still be a 200 with `now: null`, not a 404.
		const realFetch = globalThis.fetch;
		globalThis.fetch = (async () => new Response('{}', { status: 503 })) as typeof fetch;
		__resetRelay();

		let res;
		try {
			res = await call(null, '/radio');
		} finally {
			globalThis.fetch = realFetch;
			__resetRelay();
		}

		expect(res.status).toBe(200);
		expect(res.body.now).toBeNull();
		expect(res.body.queue).toEqual([]);
		expect(res.body.played).toEqual([]);
	});

	it('keeps the shape the dock reads', async () => {
		const res = await call(null, '/radio');
		const body = res.body as Record<string, unknown>;

		expect(body).toHaveProperty('now');
		expect(body).toHaveProperty('queue');
		expect(body).toHaveProperty('played');
	});

	// The endpoint has to read the live station, not a copy: a requested track is
	// what the dock's mini player draws, so it must appear on the next poll.
	it('serves a requested track as the current one', async () => {
		radio.request('Test Signal', 'Harness', 'someone');

		const res = await call(null, '/radio');
		const now = res.body.now as Record<string, unknown>;

		expect(now?.title).toBe('Test Signal');
		expect(now?.artist).toBe('Harness');
		expect(now?.requester).toBe('someone');
		expect(typeof now?.elapsed).toBe('number');
	});
});
