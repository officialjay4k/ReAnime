import { describe, expect, it } from 'vitest';
import { airingHero } from '../src/lib/hero';

const ep = (id: string, date: string, extra: Record<string, unknown> = {}) => ({
	anime_id: id,
	episode_date: date,
	title: { romaji: id },
	...extra
});

const TURN = 45 * 60 * 1000;

describe('airingHero', () => {
	it('draws every slide from the airing list, starting at the episode on now', () => {
		const now = Date.parse('2026-12-22T12:30:00Z');
		const slides = airingHero(
			[
				{
					episodes: [
						ep('later', '2026-12-22T14:00:00Z'),
						ep('now', '2026-12-22T12:25:00Z'),
						ep('next', '2026-12-22T12:55:00Z'),
						ep('gone', '2026-12-22T09:00:00Z')
					]
				}
			],
			12,
			now
		).map((slide) => slide.anime_id);

		expect(new Set(slides)).toEqual(new Set(['now', 'next', 'later', 'gone']));
		expect(slides).toContain('now');
	});

	it('turns the lead over every 45 minutes and repeats after a full cycle', () => {
		const schedule = [
			{
				episodes: [
					ep('a', '2026-12-22T20:00:00Z'),
					ep('b', '2026-12-22T21:00:00Z'),
					ep('c', '2026-12-22T22:00:00Z')
				]
			}
		];
		const now = Date.parse('2026-12-22T12:20:00Z');
		const at = (offset: number) => airingHero(schedule, 3, now + offset).map((s) => s.anime_id);

		const first = at(0);
		const second = at(TURN);
		const cycled = at(TURN * 3);

		expect(second).not.toEqual(first);
		expect([...second].sort()).toEqual([...first].sort());
		expect(cycled).toEqual(first);
	});

	it('shows one slide per anime when a sub and a dub air a minute apart', () => {
		const hero = airingHero(
			[
				{
					episodes: [ep('goblin', '2026-12-21T13:01:00Z'), ep('goblin', '2026-12-21T13:00:00Z')]
				}
			],
			12,
			Date.parse('2026-12-21T12:30:00Z')
		);

		expect(hero).toHaveLength(1);
		expect(hero[0].episode_date).toBe('2026-12-21T13:00:00Z');
	});

	it('wraps to the start of the week once every episode has aired', () => {
		const hero = airingHero(
			[{ episodes: [ep('a', '2026-12-20T01:00:00Z'), ep('b', '2026-12-20T02:00:00Z')] }],
			12,
			Date.parse('2026-12-27T23:00:00Z')
		);

		expect(hero.map((slide) => slide.anime_id).sort()).toEqual(['a', 'b']);
	});

	it('returns nothing rather than throwing when the schedule is empty', () => {
		expect(airingHero([], 12)).toEqual([]);
		expect(airingHero([{ episodes: [] }], 12)).toEqual([]);
	});
});
