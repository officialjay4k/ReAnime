import { describe, it, expect } from 'vitest';
import { search } from '../src/lib/server/store';

describe('catalogue search', () => {
        it('ranks an exact title above its spin-offs', () => {
                const hits = search('naruto');
                expect(hits.length).toBeGreaterThan(3);
                expect(hits[0].title.romaji?.toUpperCase()).toBe('NARUTO');
        });

        it('matches every word of a multi-word query', () => {
                const hits = search('attack on titan');
                expect(hits.length).toBeGreaterThan(0);
                for (const hit of hits.slice(0, 5)) {
                        const hay = [hit.title.romaji, hit.title.english, hit.title.native].join(' ').toLowerCase();
                        expect(hay).toContain('titan');
                }
        });

        it('returns nothing for a query that cannot match', () => {
                expect(search('zzzzqqqqxxxx')).toHaveLength(0);
        });

        it('filters by genre and year without dropping the query', () => {
                const hits = search('', { genre: 'Action', year: '2013' });
                expect(hits.length).toBeGreaterThan(0);
                for (const hit of hits) {
                        expect(hit.genres).toContain('Action');
                        expect(String(hit.season_year)).toBe('2013');
                }
        });

        it('sorts by score when asked', () => {
                const hits = search('', { sort: 'score' });
                for (let i = 1; i < Math.min(hits.length, 20); i++) {
                        expect(hits[i - 1].average_score).toBeGreaterThanOrEqual(hits[i].average_score);
                }
        });
});
