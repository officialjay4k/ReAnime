import { describe, expect, it } from 'vitest';
import { spotlightHero } from '../src/lib/hero';

const row = (id: string, popularity: number, score = 0) => ({
anime_id: id,
average_score: score,
popularity,
title: { romaji: id }
});

describe('spotlightHero', () => {
it('leads with the most-tracked title, the way the reference does', () => {
const slides = spotlightHero([
[row('black-clover-2', 122_914, 88), row('one-piece', 779_440, 87)],
[row('bleach', 400_000, 85)]
]);

expect(slides.map((slide) => slide.anime_id)).toEqual(['one-piece', 'bleach', 'black-clover-2']);
});

it('breaks a popularity tie with rating', () => {
const slides = spotlightHero([[row('quiet', 400, 78), row('loved', 400, 91)]]);

expect(slides.map((slide) => slide.anime_id)).toEqual(['loved', 'quiet']);
});

it('merges the rails, keeping one slide per anime in the order first seen', () => {
const slides = spotlightHero([
[row('a', 900)],
[row('b', 800), row('a', 950)],
null,
[row('c', 700), { anime_id: undefined, popularity: 9_999 } as never]
]);

expect(slides.map((slide) => slide.anime_id)).toEqual(['a', 'b', 'c']);
});

it('caps the carousel and survives an empty catalogue', () => {
const many = Array.from({ length: 20 }, (_, i) => row(`a${i}`, 50 + i));

expect(spotlightHero([many], 12)).toHaveLength(12);
expect(spotlightHero([[row('only', 1)]], 12)).toHaveLength(1);
expect(spotlightHero([])).toEqual([]);
expect(spotlightHero([[], null, undefined])).toEqual([]);
});
});
