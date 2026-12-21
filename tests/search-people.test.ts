import { describe, expect, it } from 'vitest';
import { animeHas, knowsPeople } from '$lib/server/filters';
import { search } from '$lib/server/store';

describe('people facets read the harvested credit index', () => {
	it('knows names that the detail snapshot never captured', () => {
		expect(knowsPeople('staff', 'John Ledford')).toBe(true);
		expect(knowsPeople('studio', 'MAPPA')).toBe(true);
		expect(knowsPeople('staff', 'zzz nobody zzz')).toBe(false);
	});

	it('credits a title to a staff member the snapshot does not list', () => {
		// A title from beyond the captured detail set, credited through AniList.
		const hits = search('', { staff: 'John Ledford' });
		expect(hits.length).toBeGreaterThan(11);
		expect(hits.every((anime) => animeHas(anime.anime_id, 'staff', ['John Ledford']))).toBe(true);
	});

	it('still excludes a staff member from the same result set', () => {
		const included = search('', { staff: 'John Ledford' });
		const excluded = search('', { staff: '!John Ledford' });
		expect(included.length + excluded.length).toBeGreaterThan(1000);
		expect(excluded.some((anime) => animeHas(anime.anime_id, 'staff', ['John Ledford']))).toBe(
			false
		);
	});
});
