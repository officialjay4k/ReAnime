import { describe, expect, it } from 'vitest';
import { relationBaseTitle, relationLabel } from '$lib/relations';

// The titles and the kickers the reference prints on its Attack on Titan Season 3
// preview page, in rail order.
const AOT = [
	['Attack on Titan', 'TV', 'SEASON 1'],
	['Attack on Titan OVA', 'OVA', 'OVA'],
	['Attack on Titan Part I: Crimson Bow and Arrow', 'MOVIE', 'MOVIE'],
	['Attack on Titan: No Regrets', 'OVA', 'OVA: NO REGRETS'],
	['Attack on Titan Part II: Wings of Freedom', 'MOVIE', 'MOVIE: PART II: WINGS OF FREEDOM'],
	['Attack on Titan: Junior High', 'TV', 'JUNIOR HIGH'],
	['Attack on Titan Season 2', 'TV', 'SEASON 2'],
	['Attack on Titan: Lost Girls', 'OVA', 'OVA: LOST GIRLS'],
	['Attack on Titan: The Roar of Awakening', 'MOVIE', 'MOVIE: THE ROAR OF AWAKENING'],
	['Attack on Titan Season 3', 'TV', 'SEASON 3'],
	['Attack on Titan Season 3 Part 2', 'TV', 'SEASON 3, PART 2'],
	['Attack on Titan ~Chronicle~', 'MOVIE', 'MOVIE: ~CHRONICLE~']
] as const;

describe('relation labels', () => {
	const base = relationBaseTitle(
		AOT.filter(([, format]) => format === 'TV').map(([title]) => title),
		'Attack on Titan Season 3'
	);

	it('measures every sibling against the shortest TV title', () => {
		expect(base).toBe('Attack on Titan');
	});

	for (const [title, format, expected] of AOT) {
		it(`${title} reads ${expected}`, () => {
			expect(relationLabel(title, base, format)).toBe(expected);
		});
	}

	it('falls back to the current title when the set has no TV entries', () => {
		expect(relationBaseTitle(['Some OVA'], 'Fallback Show')).toBe('Some OVA');
		expect(relationBaseTitle([], 'Fallback Show')).toBe('Fallback Show');
	});

	it('numbers a bare ordinal title as a season', () => {
		expect(relationLabel('Show', 'Show', 'TV')).toBe('SEASON 1');
		expect(relationLabel('Show 2nd Season', 'Show', 'TV')).toBe('SEASON 2');
		expect(relationLabel('Show II', 'Show', 'TV')).toBe('SEASON 2');
	});

	it('gives an over-long leftover just the format', () => {
		expect(relationLabel('Show: A Very Long Subtitle Indeed', 'Show', 'TV')).toBe('SERIES');
		expect(relationLabel('Show: A Very Long Subtitle Indeed', 'Show', 'OVA')).toBe('OVA');
	});
});
