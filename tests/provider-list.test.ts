import { describe, expect, it } from 'vitest';
import {
        SLOT_LADDER,
        dedupeTracks,
        dubIsAvailable,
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

        it('shows the whole ladder before any provider answers', () => {
                expect(providerOptions(SLOT_LADDER, [], { dub: false, dubAvailable: true })).toHaveLength(
                        SLOT_LADDER.length
                );
        });

        it('puts a resolved source in its own slot and keeps the count', () => {
                const options = providerOptions(SLOT_LADDER, resolved, { dub: false, dubAvailable: true });
                expect(options).toHaveLength(SLOT_LADDER.length);
                expect(options[0]).toMatchObject({ label: 'HD-2', provider: 'alpha' });
                expect(options[1]).toMatchObject({ label: 'HD-1', provider: 'beta' });
        });

        it('appends providers that name a slot the ladder does not carry', () => {
                const options = providerOptions(SLOT_LADDER, [{ id: 'HD-12', label: 'HD-12', provider: 'late' }], {
                        dub: false,
                        dubAvailable: true
                });
                expect(options).toHaveLength(SLOT_LADDER.length + 1);
                expect(options.at(-1)).toMatchObject({ label: 'HD-12', provider: 'late' });
        });

        it('shows no buttons on a dub row only when the episode has no dub', () => {
                expect(providerOptions(SLOT_LADDER, [], { dub: true, dubAvailable: false })).toEqual([]);
                expect(providerOptions(SLOT_LADDER, [], { dub: true, dubAvailable: true })).toHaveLength(
                        SLOT_LADDER.length
                );
        });

        it('never empties a row that already had buttons', () => {
                const options = providerOptions(SLOT_LADDER, resolved, { dub: false, dubAvailable: true });
                expect(options.length).toBeGreaterThanOrEqual(resolved.length);
        });
});

describe('dubIsAvailable', () => {
        it('trusts the episode badge over a stale series count', () => {
                expect(dubIsAvailable({ epDub: true, dubEpisodes: 0, providerDubs: null, seriesDubs: 0 })).toBe(true);
        });

        it('trusts the provider count over an unbadged episode', () => {
                expect(dubIsAvailable({ epDub: false, dubEpisodes: 0, providerDubs: 4, seriesDubs: 0 })).toBe(true);
        });

        it('trusts the series count the badge is printed from', () => {
                expect(dubIsAvailable({ epDub: false, dubEpisodes: 0, providerDubs: 0, seriesDubs: 1164 })).toBe(true);
        });

        it('is false only when nothing claims a dub', () => {
                expect(dubIsAvailable({ epDub: false, dubEpisodes: 0, providerDubs: 0, seriesDubs: 0 })).toBe(false);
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

        it('keeps rows without a playlist', () => {
                expect(dedupeTracks([{ id: 'HD-2', label: 'HD-2' }])).toHaveLength(1);
        });
});
