import { describe, expect, it } from 'vitest';
import { topHero } from '../src/lib/hero';

const row = (id: string, score: number, popularity = 0) => ({
	anime_id: id,
	average_score: score,
	popularity,
	title: { romaji: id }
});

describe('topHero', () => {
	it('leads with the highest-rated title, not the next thing to air', () => {
		const slides = topHero([row('mid', 78, 900), row('best', 92, 10), row('low', 61, 5000)]);

		expect(slides.map((slide) => slide.anime_id)).toEqual(['best', 'mid', 'low']);
	});

	it('breaks a score tie with popularity', () => {
		const slides = topHero([row('quiet', 85, 40), row('everyone', 85, 400)]);

		expect(slides.map((slide) => slide.anime_id)).toEqual(['everyone', 'quiet']);
	});

	it('keeps one slide per anime and ignores rows without an id', () => {
		const slides = topHero([
			row('a', 80),
			row('a', 95),
			{ anime_id: undefined, average_score: 99 },
			row('b', 70)
		] as never);

		expect(slides.map((slide) => slide.anime_id)).toEqual(['a', 'b']);
	});

	it('caps the carousel and survives an empty catalogue', () => {
		const many = Array.from({ length: 20 }, (_, i) => row(`a${i}`, 50 + i));

		expect(topHero(many, 12)).toHaveLength(12);
		expect(topHero([], 12)).toEqual([]);
		expect(topHero(null)).toEqual([]);
	});
});
