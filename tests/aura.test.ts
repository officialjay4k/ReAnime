import { describe, expect, it } from 'vitest';
import { auraComment, auraLike, auraPost, auraRating, auraWatchlist, type AuraRow } from '../src/lib/server/aura';

const NOW = '2026-12-16T10:00:00.000Z';
const row = (key: string, amount: number, at = NOW): AuraRow => ({ user_id: 'u1', key, amount, reason: '', at });

describe('Selenite from the watchlist and ratings', () => {
	it('pays one the first time an anime is added, and only once', () => {
		expect(auraWatchlist({ ledger: [], animeId: 'a1', at: NOW }).amount).toBe(1);
		expect(auraWatchlist({ ledger: [row('aura:watchlist:a1', 1)], animeId: 'a1', at: NOW }).amount).toBe(0);
	});

	it('stops after ten adds in a UTC day', () => {
		const ten = Array.from({ length: 10 }, (_, i) => row(`aura:watchlist:a${i}`, 1));
		expect(auraWatchlist({ ledger: ten, animeId: 'a99', at: NOW }).amount).toBe(0);
	});

	it('pays one for a first rating, ten a day', () => {
		expect(auraRating({ ledger: [], animeId: 'a1', at: NOW }).amount).toBe(1);
		expect(auraRating({ ledger: [row('aura:rating:a1', 1)], animeId: 'a1', at: NOW }).amount).toBe(0);
		const ten = Array.from({ length: 10 }, (_, i) => row(`aura:rating:a${i}`, 1));
		expect(auraRating({ ledger: ten, animeId: 'a9', at: NOW }).amount).toBe(0);
	});
});

describe('Selenite from content', () => {
	it('pays a comment one, with no cap, but not for one-liners', () => {
		expect(auraComment({ ledger: [], id: 'c1', length: 40, at: NOW }).amount).toBe(1);
		expect(auraComment({ ledger: [], id: 'c2', length: 5, at: NOW }).amount).toBe(0);
		const many = Array.from({ length: 60 }, (_, i) => row(`aura:comment:c${i}`, 1));
		expect(auraComment({ ledger: many, id: 'c99', length: 40, at: NOW }).amount).toBe(1);
	});

	it('pays a post two, and never the same post twice', () => {
		expect(auraPost({ ledger: [], id: 'p1', at: NOW }).amount).toBe(2);
		expect(auraPost({ ledger: [row('aura:post:p1', 2)], id: 'p1', at: NOW }).amount).toBe(0);
	});
});

describe('Selenite from likes received', () => {
	const base = { ledger: [], id: 'like1', at: NOW, likerAgeDays: 30, likerEpisodes: 12, selfLike: false };

	it('pays one per like', () => {
		expect(auraLike(base).amount).toBe(1);
	});

	it('ignores self-likes and likes from accounts that never watched', () => {
		expect(auraLike({ ...base, selfLike: true }).amount).toBe(0);
		expect(auraLike({ ...base, likerEpisodes: 0 }).amount).toBe(0);
	});

	it('ignores accounts younger than three days', () => {
		expect(auraLike({ ...base, likerAgeDays: 2.9 }).amount).toBe(0);
		expect(auraLike({ ...base, likerAgeDays: 3 }).amount).toBe(1);
	});

	it('pays a given like once', () => {
		expect(auraLike({ ...base, ledger: [row('aura:like:like1', 1)] }).amount).toBe(0);
	});
});
