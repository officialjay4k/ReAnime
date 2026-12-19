import { describe, expect, it } from 'vitest';
import { chatAward, completionAward, episodeAward, socialAward, streakAward, type AwardRow } from '../src/lib/server/xp-award';

const NOW = '2026-12-16T10:00:00.000Z';
const row = (key: string, amount: number, at = NOW): AwardRow => ({ user_id: 'u1', key, amount, reason: '', at });

// Amounts are display units, so 10 is the 1,000 XP the guide publishes for an episode.

describe('episode award', () => {
	it('pays a full episode watched past half way', () => {
		const decision = episodeAward({
			ledger: [],
			animeId: 'a1',
			episodeId: '1',
			watchedFraction: 0.6,
			seconds: 1440,
			level: 5,
			at: NOW
		});
		expect(decision.amount).toBe(10);
		expect(decision.reason).toBe('Episode watched');
	});

	it('pays nothing under half way, but records why', () => {
		const decision = episodeAward({
			ledger: [],
			animeId: 'a1',
			episodeId: '1',
			watchedFraction: 0.4,
			seconds: 1440,
			level: 5,
			at: NOW
		});
		expect(decision.amount).toBe(0);
		expect(decision.reason).toContain('50%');
	});

	it('does not let a refusal consume the key', () => {
const refused = [{ ...row('episode:a1:1', 0), reason: 'Less than 50% of it actually played' }];
const decision = episodeAward({
ledger: refused,
animeId: 'a1',
episodeId: '1',
watchedFraction: 0.9,
seconds: 1440,
level: 5,
at: NOW
});
expect(decision.amount).toBe(10);
});

it('pays an episode only once, ever', () => {
		const ledger = [row('episode:a1:1', 10)];
		expect(
			episodeAward({ ledger, animeId: 'a1', episodeId: '1', watchedFraction: 1, seconds: 1440, level: 5, at: NOW })
				.amount
		).toBe(0);
	});

	it('pays eight episodes in full, then 200 each, then nothing after forty', () => {
		const eight = Array.from({ length: 8 }, (_, i) => row(`episode:a:${i + 1}`, 10));
		expect(
			episodeAward({ ledger: eight, animeId: 'a', episodeId: '9', watchedFraction: 1, seconds: 1440, level: 5, at: NOW })
				.amount
		).toBe(2);

		const forty = Array.from({ length: 40 }, (_, i) => row(`episode:a:${i + 1}`, 10));
		expect(
			episodeAward({ ledger: forty, animeId: 'a', episodeId: '41', watchedFraction: 1, seconds: 1440, level: 5, at: NOW })
				.amount
		).toBe(0);
	});

	it('ignores yesterday\u2019s episodes when counting today', () => {
		const ledger = [row('episode:a:1', 10, '2026-12-15T10:00:00.000Z')];
		expect(
			episodeAward({ ledger, animeId: 'a', episodeId: '2', watchedFraction: 1, seconds: 1440, level: 5, at: NOW })
				.amount
		).toBe(10);
	});

	it('refuses clips too short to be an episode', () => {
		expect(
			episodeAward({ ledger: [], animeId: 'a', episodeId: '1', watchedFraction: 1, seconds: 120, level: 5, at: NOW })
				.amount
		).toBe(0);
	});
});

describe('social award', () => {
	it('pays 500 XP for a real comment', () => {
		const decision = socialAward({ ledger: [], id: 'c1', kind: 'comment', length: 40, level: 5, at: NOW });
		expect(decision.amount).toBe(5);
	});

	it('refuses one-liners', () => {
		expect(socialAward({ ledger: [], id: 'c1', kind: 'comment', length: 3, level: 5, at: NOW }).amount).toBe(0);
	});

	it('shares one daily cap across comments, posts and ratings', () => {
		const ledger = Array.from({ length: 20 }, (_, i) => row(`social:comment:c${i}`, 5));
		const decision = socialAward({ ledger, id: 'fresh', kind: 'comment', length: 40, level: 5, at: NOW });
		expect(decision.amount).toBe(0);
		expect(decision.reason).toContain('limit');
	});

	it('doubles the rate and the cap at level 80', () => {
		const maxed = Array.from({ length: 20 }, (_, i) => row(`social:comment:c${i}`, 10));
		expect(socialAward({ ledger: maxed, id: 'n1', kind: 'comment', length: 40, level: 80, at: NOW }).amount).toBe(10);
		const boostedCap = Array.from({ length: 40 }, (_, i) => row(`social:comment:c${i}`, 10));
		expect(socialAward({ ledger: boostedCap, id: 'n2', kind: 'comment', length: 40, level: 80, at: NOW }).amount).toBe(0);
	});

	it('pays a post comment 100 XP, or 200 from level 80', () => {
		expect(socialAward({ ledger: [], id: 'pc1', kind: 'post-comment', length: 40, level: 5, at: NOW }).amount).toBe(1);
		expect(socialAward({ ledger: [], id: 'pc2', kind: 'post-comment', length: 40, level: 80, at: NOW }).amount).toBe(2);
	});
});

describe('completion award', () => {
	it('pays 5,000 XP once per series, with history behind it', () => {
		const decision = completionAward({ ledger: [], animeId: 'a1', hasHistory: true, at: NOW });
		expect(decision.amount).toBe(50);
		expect(completionAward({ ledger: [row('completion:a1', 50)], animeId: 'a1', hasHistory: true, at: NOW }).amount).toBe(0);
	});

	it('pays nothing without watch history, and only twice a day', () => {
		expect(completionAward({ ledger: [], animeId: 'a1', hasHistory: false, at: NOW }).amount).toBe(0);
		const two = [row('completion:a1', 50), row('completion:a2', 50)];
		expect(completionAward({ ledger: two, animeId: 'a3', hasHistory: true, at: NOW }).amount).toBe(0);
	});
});

describe('streak award', () => {
	it('starts at 2,000 XP and grows 500 a day to a 5,000 cap', () => {
		expect(streakAward({ ledger: [], streak: 0, lastPaidDay: null, at: NOW }).decision.amount).toBe(20);
		const second = streakAward({ ledger: [], streak: 1, lastPaidDay: '2026-12-15', at: NOW });
		expect(second.decision.amount).toBe(25);
		expect(second.streak).toBe(2);
		const long = streakAward({ ledger: [], streak: 30, lastPaidDay: '2026-12-15', at: NOW });
		expect(long.decision.amount).toBe(50);
	});

	it('resets after a missed day and refuses a second payment', () => {
		expect(streakAward({ ledger: [], streak: 9, lastPaidDay: '2026-12-13', at: NOW }).streak).toBe(1);
		expect(streakAward({ ledger: [], streak: 4, lastPaidDay: '2026-12-16', at: NOW }).decision.amount).toBe(0);
	});
});

describe('chat award', () => {
	it('pays nothing below level 80 and once per six-hour window after', () => {
		expect(chatAward({ ledger: [], level: 79, length: 40, at: NOW }).amount).toBe(0);
		const paid = chatAward({ ledger: [], level: 80, length: 40, at: NOW });
		expect(paid.amount).toBe(1);
		expect(chatAward({ ledger: [row(paid.key, 1)], level: 80, length: 40, at: '2026-12-16T11:30:00.000Z' }).amount).toBe(0);
	});
});
