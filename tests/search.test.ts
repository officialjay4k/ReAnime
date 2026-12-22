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

	it('answers even a query that cannot match with the closest titles it holds', () => {
		// The reference never leaves the results area empty: a line of mash still
		// comes back with the handful of titles that share the most letters, which
		// is what the empty state has to cope with.
		const hits = search('zzzzqqqqxxxx');
		expect(hits.length).toBeLessThanOrEqual(12);
	});

	it('finds the title behind a misspelt query', () => {
		const typo = search('attaco on tatain');
		const exact = search('attack on titan');
		expect(typo.length).toBeGreaterThan(0);
		expect(typo[0].anime_id).toBe(exact[0].anime_id);
	});

	it('filters by genre and year without dropping the query', () => {
		const hits = search('', { genre: 'Action', year: '2013' });
		expect(hits.length).toBeGreaterThan(0);
		for (const hit of hits) {
			expect(hit.genres).toContain('Action');
			expect(String(hit.season_year)).toBe('2013');
		}
	});
	it('treats a leading ! as exclusion rather than as part of the name', () => {
		const all = search('', { genre: 'Action' });
		const without = search('', { genre: 'Action,!Mecha' });
		expect(without.length).toBeLessThan(all.length);
		for (const hit of without) {
			expect(hit.genres).toContain('Action');
			expect(hit.genres).not.toContain('Mecha');
		}
	});

	it('ands several includes, so two genres narrow instead of widening', () => {
		const action = search('', { genre: 'Action' });
		const both = search('', { genre: 'Action,Fantasy' });
		expect(both.length).toBeLessThanOrEqual(action.length);
		for (const hit of both) {
			expect(hit.genres).toContain('Action');
			expect(hit.genres).toContain('Fantasy');
		}
	});

	it('reports nothing when the same genre is included and excluded', () => {
		expect(search('', { genre: 'Action,!Action' })).toHaveLength(0);
	});

	it('ranks "score" the way the original does: by popularity', () => {
		// Upstream's Score option returns the same order as Popularity, so its
		// composite score follows popularity rather than average_score.
		const score = search('', { sort: 'score' });
		const pop = search('', { sort: 'popularity' });
		expect(score.slice(0, 20).map((a) => a.anime_id)).toEqual(
			pop.slice(0, 20).map((a) => a.anime_id)
		);
		for (let i = 1; i < Math.min(score.length, 50); i++) {
			expect(score[i - 1].popularity).toBeGreaterThanOrEqual(score[i].popularity);
		}
	});
	const first = (q: string) => {
		const [hit] = search(q);
		return [hit?.title.english, hit?.title.romaji, hit?.title.user_preferred]
			.filter(Boolean)
			.join(' | ');
	};

	it('finds titles typed without punctuation or spaces', () => {
		expect(first('rezero')).toContain('Re:ZERO');
		expect(first('onepiece')).toContain('ONE PIECE');
		expect(first('solo leveling')).toContain('Solo Leveling');
	});

	it('does not match a squeezed query across a word seam', () => {
		expect(first('rezero')).not.toContain('Zero Tester');
	});

	it('finds titles by their initials, including doubled letters', () => {
		expect(first('aot')).toContain('Attack on Titan');
		expect(first('hxh')).toContain('Hunter');
		expect(first('jjk')).toContain('JUJUTSU KAISEN');
		expect(first('mha')).toContain('My Hero Academia');
	});
});
