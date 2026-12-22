import { describe, expect, it } from 'vitest';
import { seriesKey } from '../src/lib/server/anime-detail';

describe('seriesKey', () => {
	it('reduces a season and part suffix to the root title', () => {
		expect(seriesKey('Attack on Titan Season 3 Part 2')).toBe('attack on titan');
		expect(seriesKey('Attack on Titan Final Season Part 3')).toBe('attack on titan');
		expect(seriesKey('My Hero Academia 4th Season')).toBe('my hero academia');
	});

	it('strips a movie marker so films sit with their series', () => {
		expect(seriesKey('Demon Slayer: Kimetsu no Yaiba Movie')).toBe('demon slayer kimetsu no yaiba');
	});

	it('leaves a plain title alone', () => {
		expect(seriesKey('Hyouka')).toBe('hyouka');
		expect(seriesKey('Jujutsu Kaisen')).toBe('jujutsu kaisen');
	});

	it('drops punctuation and collapses whitespace', () => {
		expect(seriesKey('HAIKYU!! 2nd Season')).toBe('haikyu');
		expect(seriesKey('  Steins;Gate  ')).toBe('steins gate');
	});

	it('returns an empty string for a missing title', () => {
		expect(seriesKey(undefined)).toBe('');
		expect(seriesKey(null)).toBe('');
	});
});
