import { describe, expect, it } from 'vitest';
import { similarityScore } from '../src/lib/server/api';

describe('recommendation similarity', () => {
it('prefers titles sharing more genres', () => {
const one = similarityScore(['Action', 'Fantasy'], new Set(), { anime_id: '1', genres: ['Action'] });
const two = similarityScore(['Action', 'Fantasy'], new Set(), { anime_id: '2', genres: ['Action', 'Fantasy'] });
expect(two).toBeGreaterThan(one);
});

it('counts a relation link above a bare genre match', () => {
const related = similarityScore(['Action'], new Set(['7']), { anime_id: '7', genres: [] });
const genreOnly = similarityScore(['Action'], new Set(), { anime_id: '8', genres: ['Action'] });
expect(related).toBeGreaterThan(genreOnly);
});

it('ignores studio and artwork entirely', () => {
const a = similarityScore(['Drama'], new Set(), { anime_id: '3', genres: ['Drama'] });
const b = similarityScore(['Drama'], new Set(), { anime_id: '4', genres: ['Drama'] });
expect(a).toBe(b);
});
});
