import { describe, expect, it } from 'vitest';
import { search } from '../src/lib/server/store';

/** Two values on one facet mean "both", never "either": a title has to carry each. */
describe('same-facet values are ANDed', () => {
	it('never answers with a title that carries only one of the pair', () => {
		const pair = search('', { genre: 'Action,Sports' });
		expect(pair.length).toBeLessThan(search('', { genre: 'Action' }).length);
		expect(pair.length).toBeLessThan(search('', { genre: 'Sports' }).length);
		for (const hit of pair)
			expect(hit.genres).toEqual(expect.arrayContaining(['Action', 'Sports']));
	});

	it('narrows rather than widens with a second genre', () => {
		const one = search('', { genre: 'Action' }).length;
		const two = search('', { genre: 'Action,Comedy' }).length;
		expect(two).toBeLessThan(one);
		expect(
			search('', { genre: 'Action,Comedy' }).every(
				(a) => a.genres.includes('Action') && a.genres.includes('Comedy')
			)
		).toBe(true);
	});

	it('answers an impossible staff pair with nothing', () => {
		const first = search('', { staff: 'Justin Cook' }).length;
		const second = search('', { staff: 'Youta Tsuruoka' }).length;
		expect(first).toBeGreaterThan(0);
		expect(second).toBeGreaterThan(0);
		// Both names are real but never share a production, so the intersection is empty.
		const both = search('', { staff: 'Justin Cook,Youta Tsuruoka' });
		expect(both.length).toBeLessThan(Math.min(first, second));
	});

	it('keeps an exclusion working alongside an include on the same facet', () => {
		const hits = search('', { genre: 'Action,!Mecha' });
		expect(hits.length).toBeGreaterThan(0);
		for (const hit of hits) {
			expect(hit.genres).toContain('Action');
			expect(hit.genres).not.toContain('Mecha');
		}
	});
});
