import { describe, expect, it } from 'vitest';
import { mergeServers } from '../src/lib/server-menu';

const row = (id: string, hls: string, label = id) => ({ id, label, hls, language: 'sub' });

describe('mergeServers', () => {
	it('keeps the playing source first and appends what the second sweep found', () => {
		const playing = row('HD-2', 'https://a/m.m3u8', 'mmani');
		const merged = mergeServers([playing], [
			row('HD-2', 'https://a/m.m3u8', 'mmani'),
			row('HD-1', 'https://b/a.m3u8', 'anihq')
		]);
		expect(merged.map((r) => r.id)).toEqual(['HD-2', 'HD-1']);
		expect(merged[0]).toBe(playing);
		expect(merged[1].hls).toBe('https://b/a.m3u8');
	});

	it('gives a new row the first free slot instead of reusing a taken name', () => {
		const merged = mergeServers([row('HD-2', 'https://a/m.m3u8')], [row('HD-2', 'https://b/a.m3u8')]);
		expect(merged).toHaveLength(2);
		expect(merged[1].id).toBe('HD-1');
	});

	it('matches on the stream URL, so the same source twice is one button', () => {
		const merged = mergeServers(
			[row('HD-2', 'https://a/m.m3u8')],
			[row('HD-2', 'https://a/m.m3u8'), row('HD-1', 'https://a/m.m3u8')]
		);
		expect(merged).toHaveLength(1);
	});

	it('treats a re-signed URL of the same source as the same button', () => {
		const playing = { id: 'HD-2', label: 'VOE', provider: 'mmani', hls: 'https://x/sig=1' };
		const resigned = { id: 'HD-2', label: 'VOE', provider: 'mmani', hls: 'https://x/sig=2' };
		expect(mergeServers([playing], [resigned])).toHaveLength(1);
	});

	it('keeps two sources of one provider apart when their names differ', () => {
		const a = { id: 'HD-2', label: 'VOE', provider: 'mmani', hls: 'https://x/a' };
		const b = { id: 'HD-1', label: 'Vidstream-2', provider: 'mmani', hls: 'https://x/b' };
		expect(mergeServers([a], [b])).toHaveLength(2);
	});

	it('ignores a row with no stream', () => {
		expect(mergeServers([], [row('HD-2', '')])).toEqual([]);
	});

	it('keeps a distinct label when the slot name is taken', () => {
		const merged = mergeServers(
			[{ id: 'HD-2', label: 'HD-2', hls: 'https://a/m.m3u8' }],
			[{ id: 'HD-2', label: 'HD-2', hls: 'https://b/a.m3u8' }]
		);
		expect(merged[1].id).toBe('HD-1');
		expect(merged[1].label).toBe('HD-1');
	});

	it('returns the existing menu untouched when nothing new arrived', () => {
		const existing = [row('HD-2', 'https://a/m.m3u8')];
		expect(mergeServers(existing, [])).toEqual(existing);
	});
});
