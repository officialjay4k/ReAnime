import { describe, expect, it } from 'vitest';
import { setStreamSecret } from '../src/lib/server/stream-token';
import { resignRelay, resignRow } from '../src/lib/server/relay-sign';

describe('resignRelay', () => {
	it('rebuilds a signature minted under another key so it verifies under this one', async () => {
		setStreamSecret('key-a');
		const { signQuery, verifyQuery } = await import('../src/lib/server/stream-token');
		const stale = `/api/v1/stream/manifest?${signQuery('dT1odHRwczovL2V4YW1wbGUuY29tL20ubTN1OA', 'az1rZXk')}`;
		setStreamSecret('key-b');
		const fresh = resignRelay(stale);
		const query = new URLSearchParams(fresh.slice(fresh.indexOf('?') + 1));
		expect(verifyQuery(query)).toBe(true);
		expect(query.get('u')).toBe('dT1odHRwczovL2V4YW1wbGUuY29tL20ubTN1OA');
		expect(query.get('k')).toBe('az1rZXk');
	});

	it('leaves third-party and plain URLs alone', () => {
		setStreamSecret('key-a');
		expect(resignRelay('https://cdn.example/a.m3u8?token=1')).toBe(
			'https://cdn.example/a.m3u8?token=1'
		);
		expect(resignRelay('/subtitles/en.vtt')).toBe('/subtitles/en.vtt');
		expect(resignRelay('')).toBe('');
	});

	it('re-signs the playlist, the sprite and every subtitle of a row', async () => {
		setStreamSecret('key-c');
		const { verifyQuery, signQuery } = await import('../src/lib/server/stream-token');
		const row = resignRow({
			hls: `/api/v1/stream/manifest?${signQuery('dT1h')}`,
			thumbnails: `/api/v1/stream/thumb?${signQuery('dT1i')}`,
			subtitles: [{ label: 'English', url: `/api/v1/stream/subtitle?${signQuery('dT1j')}` }]
		});
		const check = (href?: string) =>
			verifyQuery(new URLSearchParams((href ?? '').slice((href ?? '').indexOf('?') + 1)));
		expect(check(row.hls)).toBe(true);
		expect(check(row.thumbnails)).toBe(true);
		expect(check(row.subtitles?.[0]?.url)).toBe(true);
	});
});
