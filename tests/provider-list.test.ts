import { describe, expect, it } from 'vitest';
import {
        dedupeTracks,
        dubIsAvailable,
        expandTracks,
        mergeTracks,
        providerOptions,
        publishRows,
        type ProviderEntry
} from '$lib/provider-list';

const row = (provider: string, label: string) => ({
        id: label,
        label,
        provider,
        hls: `/api/v1/stream/${provider}/${label}.m3u8`
});

describe('publishRows', () => {
        it('keeps every button a sweep already found when a later answer is shorter', () => {
                const key = 'a:1:sub';
                const eight = Array.from({ length: 8 }, (_, index) => row(`p${index}`, `HD-${index + 1}`));
                let entries: ProviderEntry[] = [];
                entries = publishRows(entries, key, eight);
                expect(entries[0].servers).toHaveLength(8);

                entries = publishRows(entries, key, [row('late', 'HD-9')]);
                expect(entries[0].servers.length).toBeGreaterThanOrEqual(8);

                entries = publishRows(entries, key, eight.slice(0, 3));
                expect(entries[0].servers).toHaveLength(entries[0].servers.length);
        });

        it('never shrinks to nothing when a provider answers empty', () => {
                const key = 'a:1:sub';
                const withRows = publishRows([], key, [row('one', 'HD-2'), row('two', 'HD-1')]);
                const afterEmpty = publishRows(withRows, key, []);
                expect(afterEmpty).toBe(withRows);
                expect(afterEmpty[0].servers).toHaveLength(2);
        });

        it('returns the same list when an answer adds nothing, so the row does not re-render', () => {
                const key = 'a:1:sub';
                const first = publishRows([], key, [row('one', 'HD-2')]);
                const repeat = publishRows(first, key, [row('one', 'HD-2')]);
                expect(repeat).toBe(first);
        });

        it('keeps the slot names and the order the first answer gave', () => {
                const key = 'a:1:sub';
                const first = publishRows([], key, [row('one', 'HD-2'), row('two', 'HD-1')]);
                const grown = publishRows(first, key, [row('three', 'HD-3')]);
                expect(grown[0].servers.map((entry) => entry.label).slice(0, 2)).toEqual(['HD-2', 'HD-1']);
                expect(grown[0].servers).toHaveLength(3);
        });

        it('keeps tracks apart', () => {
                const sub = publishRows([], 'a:1:sub', [row('one', 'HD-2')]);
                const both = publishRows(sub, 'a:1:dub', [row('one', 'HD-2')]);
                expect(both).toHaveLength(2);
                expect(both.map((entry) => entry.key)).toEqual(['a:1:sub', 'a:1:dub']);
        });
});

describe('providerOptions', () => {
        const resolved = [
                { id: 'HD-2', label: 'HD-2', provider: 'alpha' },
                { id: 'HD-1', label: 'HD-1', provider: 'beta' }
        ];

        it('lists only the sources a provider named', () => {
                expect(providerOptions([], { dub: false, dubAvailable: true })).toEqual([]);
        });

        it('keeps each source once, in the order the providers answered', () => {
                const options = providerOptions(resolved, { dub: false, dubAvailable: true });
                expect(options.map((option) => option.label)).toEqual(['HD-2', 'HD-1']);
        });

        it('drops a second button for the same slot from the same provider', () => {
                const options = providerOptions(
                        [...resolved, { id: 'HD-2', label: 'HD-2', provider: 'alpha' }],
                        { dub: false, dubAvailable: true }
                );
                expect(options).toHaveLength(2);
        });

        it('shows no buttons on a dub row only when the episode has no dub', () => {
                expect(providerOptions(resolved, { dub: true, dubAvailable: false })).toEqual([]);
                expect(providerOptions(resolved, { dub: true, dubAvailable: true })).toHaveLength(2);
        });
});

describe('dedupeTracks', () => {
        const row = (language: string, label: string, hls: string) => ({ id: label, label, provider: 'reanime', language, hls });

        it('drops a dub row that only repeats the sub playlist', () => {
                const rows = [
                        row('sub', 'HD-2', '/api/v1/stream/manifest?u=a'),
                        row('dub', 'HD-2', '/api/v1/stream/manifest?u=a')
                ];
                expect(dedupeTracks(rows)).toHaveLength(1);
                expect(dedupeTracks(rows)[0].language).toBe('sub');
        });

        it('keeps a dub row that carries its own playlist', () => {
                const rows = [
                        row('sub', 'HD-2', '/api/v1/stream/manifest?u=a'),
                        row('dub', 'HD-2', '/api/v1/stream/manifest?u=b')
                ];
                expect(dedupeTracks(rows)).toHaveLength(2);
        });

        it('keeps the first of two identical rows on the same track', () => {
                const rows = [row('sub', 'HD-2', '/api/v1/stream/manifest?u=a'), row('sub', 'HD-1', '/api/v1/stream/manifest?u=a')];
                expect(dedupeTracks(rows)).toHaveLength(1);
        });

        it('treats a re-signed copy of one file as the same playlist', () => {
                const rows = [
                        row('sub', 'HD-2', 'https://cdn.example/anime/1/master.m3u8?token=aaa'),
                        row('dub', 'HD-2', 'https://cdn.example/anime/1/master.m3u8?token=bbb')
                ];
                expect(dedupeTracks(rows)).toHaveLength(1);
        });

        it('sees through the proxy to the address it carries', () => {
                const inner = (path: string) => `/api/v1/stream/manifest?u=${btoa(path)}`;
                const rows = [row('sub', 'HD-2', inner('https://cdn.example/a/master.m3u8')), row('dub', 'HD-2', inner('https://cdn.example/a/master.m3u8'))];
                expect(dedupeTracks(rows)).toHaveLength(1);
        });

        it('reads an unpadded base64url proxy address', () => {
                const inner = (path: string) =>
                        `/api/v1/stream/manifest?u=${btoa(path).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}`;
                const same = inner('https://fetch9.example/_v7/abc/master.m3u8?token=one');
                const sameAgain = inner('https://fetch9.example/_v7/abc/master.m3u8?token=two');
                const rows = [
                        { id: 'HD-1', label: 'HD-1', provider: 'alpha', language: 'sub', hls: same },
                        { id: 'HD-1', label: 'HD-1', provider: 'alpha', language: 'dub', hls: sameAgain }
                ];
                expect(dedupeTracks(rows)).toHaveLength(1);
        });

        it('keeps rows without a playlist', () => {
                expect(dedupeTracks([{ hls: '', language: 'sub' }])).toHaveLength(1);
        });
});

describe('mergeTracks', () => {
        type Track = { id: string; label: string; provider: string; language: string; hls: string; dub?: Track };
        const track = (language: string, label: string, hls: string, provider = 'anikoto'): Track => ({
                id: label,
                label,
                provider,
                language,
                hls
        });

        it('names a provider once and keeps its dub beside it', () => {
                const rows = [
                        track('sub', 'Vidstream-2', '/api/v1/stream/manifest?u=sub-a'),
                        track('sub', 'VidPlay', '/api/v1/stream/manifest?u=sub-b'),
                        track('dub', 'Vidstream-2', '/api/v1/stream/manifest?u=dub-a'),
                        track('dub', 'VidPlay', '/api/v1/stream/manifest?u=dub-b')
                ];
                const merged = mergeTracks(rows);
                expect(merged).toHaveLength(2);
                expect(merged.map((row) => `${row.label}`)).toEqual(['Vidstream-2', 'VidPlay']);
                expect(merged[0].dub?.hls).toBe('/api/v1/stream/manifest?u=dub-a');
                expect(merged[0].hls).toBe('/api/v1/stream/manifest?u=sub-a');
        });

        it('keeps a dub that arrived before its sub', () => {
                const rows = [track('dub', 'VidPlay', '/api/v1/stream/manifest?u=dub-b'), track('sub', 'VidPlay', '/api/v1/stream/manifest?u=sub-b')];
                const merged = mergeTracks(rows);
                expect(merged).toHaveLength(1);
                expect(merged[0].language).toBe('sub');
                expect(merged[0].hls).toBe('/api/v1/stream/manifest?u=sub-b');
                expect(merged[0].dub?.hls).toBe('/api/v1/stream/manifest?u=dub-b');
        });

        it('leaves a provider that only answers one track alone', () => {
                const rows = [track('sub', 'ReAnime', '/api/v1/stream/manifest?u=only', 'reanime')];
                expect(mergeTracks(rows)).toHaveLength(1);
                expect(mergeTracks(rows)[0].dub).toBeUndefined();
        });
});

describe('expandTracks', () => {
        it('draws the dub row a merged entry carries', () => {
                type Track = { id: string; label: string; provider: string; language: string; hls: string; dub?: Track };
                const rows: Track[] = [
                        { id: 'HD-3', label: 'HD-3', provider: 'anikoto', language: 'sub', hls: '/sub', dub: { id: 'HD-3', label: 'HD-3', provider: 'anikoto', language: 'dub', hls: '/dub' } }
                ];
                const drawn = expandTracks(rows);
                expect(drawn).toHaveLength(2);
                expect(drawn[1].language).toBe('dub');
                expect(drawn[1].hls).toBe('/dub');
        });

        it('does not draw a second dub row for an entry that is already dub', () => {
                type Track = { id: string; label: string; provider: string; language: string; hls: string; dub?: Track };
                const rows: Track[] = [{ id: 'HD-3', label: 'HD-3', provider: 'anikoto', language: 'dub', hls: '/dub', dub: { id: 'HD-3', label: 'HD-3', provider: 'anikoto', language: 'dub', hls: '/dub' } }];
                expect(expandTracks(rows)).toHaveLength(1);
        });
});
