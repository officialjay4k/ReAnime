import { describe, expect, it } from 'vitest';

import { rankNewOnSite } from '../src/lib/server/home';
import type { Anime } from '../src/lib/server/store';

const anime = (over: Partial<Anime> & { anime_id: string }): Anime =>
	({
		anilist_id: 1,
		mal_id: 1,
		title: { english: over.anime_id, native: '', romaji: '', user_preferred: '' },
		description: '',
		cover_image: { color: '', extra_large: '', large: '', medium: '' },
		banner_image: '',
		clearart: '',
		format: 'TV',
		status: 'Finished',
		raw_status: 'FINISHED',
		genres: [],
		season: 'FALL',
		season_year: 2026,
		episodes: 12,
		duration: '24 min',
		subbed: 12,
		dubbed: 0,
		average_score: 70,
		mal_score: 7,
		popularity: 100,
		rating: 'PG-13',
		can_watch: true,
		can_request: false,
		studios: [],
		next_airing: null,
		...over
	}) as Anime;

const NOW = Date.UTC(2026, 11, 16);
const aired: Record<string, string> = {};
const airedOf = (a: Anime) => aired[a.anime_id] ?? '';

describe('rankNewOnSite', () => {
	it('drops titles that are still airing', () => {
		const rows = [
			anime({ anime_id: 'airing', status: 'Releasing' }),
			anime({ anime_id: 'done', status: 'Finished' })
		];
		expect(rankNewOnSite(rows, { now: NOW, airedOf }).map((a) => a.anime_id)).toEqual(['done']);
	});

	it('drops titles whose season has not started or that have no episodes', () => {
		const rows = [
			anime({ anime_id: 'future', season: 'WINTER', season_year: 2027 }),
			anime({ anime_id: 'zero', episodes: 0 }),
			anime({ anime_id: 'undated', season: '', season_year: 0 }),
			anime({ anime_id: 'kept' })
		];
		expect(rankNewOnSite(rows, { now: NOW, airedOf }).map((a) => a.anime_id)).toEqual(['kept']);
	});

	it('puts the most recently finished show first', () => {
		aired.a = '2026-12-14T00:00:00Z';
		aired.b = '2026-11-02T00:00:00Z';
		aired.c = '2013-09-29T00:00:00Z';
		const rows = [
			anime({ anime_id: 'c', season_year: 2013, popularity: 900_000 }),
			anime({ anime_id: 'b', season: 'FALL', season_year: 2026 }),
			anime({ anime_id: 'a', season: 'FALL', season_year: 2026 })
		];
		expect(rankNewOnSite(rows, { now: NOW, airedOf }).map((a) => a.anime_id)).toEqual([
			'a',
			'b',
			'c'
		]);
	});

	it('never lets a classic outrank a recent season even with huge popularity', () => {
		aired.classic = '2013-09-29T00:00:00Z';
		const rows = [
			anime({ anime_id: 'classic', season: 'SPRING', season_year: 2013, popularity: 2_000_000 }),
			anime({ anime_id: 'recent', season: 'FALL', season_year: 2026, popularity: 10 })
		];
		expect(rankNewOnSite(rows, { now: NOW, airedOf })[0].anime_id).toBe('recent');
	});

	it('breaks a same-day tie by season, then popularity', () => {
		aired.x = '2026-10-01T00:00:00Z';
		aired.y = '2026-10-01T00:00:00Z';
		aired.z = '2026-10-01T00:00:00Z';
		const rows = [
			anime({ anime_id: 'z', season: 'WINTER', season_year: 2026, popularity: 5 }),
			anime({ anime_id: 'y', season: 'FALL', season_year: 2026, popularity: 1 }),
			anime({ anime_id: 'x', season: 'FALL', season_year: 2026, popularity: 9 })
		];
		expect(rankNewOnSite(rows, { now: NOW, airedOf }).map((a) => a.anime_id)).toEqual([
			'x',
			'y',
			'z'
		]);
	});

	it('keeps catalogue order for rows with no air date', () => {
		const rows = [
			anime({ anime_id: 'first', season: 'FALL', season_year: 2026, popularity: 1 }),
			anime({ anime_id: 'second', season: 'FALL', season_year: 2026, popularity: 1 })
		];
		expect(rankNewOnSite(rows, { now: NOW, airedOf }).map((a) => a.anime_id)).toEqual([
			'first',
			'second'
		]);
	});
});
