import { describe, it, expect } from 'vitest';
import { catalogueHasEpisode } from '../src/lib/server/anivexa';

const anihq = {
        anihq: {
                meta: { id: 'shingeki-no-kyojin', title: 'Attack on Titan' },
                episodes: {
                        sub: [
                                { number: 1, id: 'watch/anihq/16498/sub/anihq-1' },
                                { number: 2, id: 'watch/anihq/16498/sub/anihq-2' }
                        ],
                        dub: [{ number: 1, id: 'watch/anihq/16498/dub/anihq-1' }]
                },
                raw: []
        }
};

describe('catalogueHasEpisode', () => {
        it('finds an episode a provider lists', () => {
                expect(catalogueHasEpisode(anihq, 'anihq', 'sub', '2')).toBe(true);
                expect(catalogueHasEpisode(anihq, 'anihq', 'dub', '1')).toBe(true);
        });

        it('is false for an episode the provider does not list', () => {
                expect(catalogueHasEpisode(anihq, 'anihq', 'sub', '3')).toBe(false);
                expect(catalogueHasEpisode(anihq, 'anihq', 'dub', '2')).toBe(false);
        });

        it('treats a provider that errored as carrying nothing', () => {
                const failed = { pahenime: { error: 'Pahenime HTTP 403', stack: 'Error: ...' } };
                expect(catalogueHasEpisode(failed, 'pahenime', 'sub', '1')).toBe(false);
        });

        it('treats a missing provider or malformed payload as carrying nothing', () => {
                expect(catalogueHasEpisode(anihq, 'anizone', 'sub', '1')).toBe(false);
                expect(catalogueHasEpisode(null, 'anihq', 'sub', '1')).toBe(false);
                expect(catalogueHasEpisode({ anihq: { episodes: { sub: 'nope' } } }, 'anihq', 'sub', '1')).toBe(
                        false
                );
        });

        it('matches the episode number the API sends as a number', () => {
                const numeric = { x: { episodes: { sub: [{ number: 12 }] } } };
                expect(catalogueHasEpisode(numeric, 'x', 'sub', '12')).toBe(true);
                expect(catalogueHasEpisode(numeric, 'x', 'sub', '1')).toBe(false);
        });
});
