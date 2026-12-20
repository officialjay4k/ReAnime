/**
 * The request pool. One row per member per title; the pool view groups them so
 * each title carries its queue size, its first and last request, and its rank.
 * A title leaves the pool by itself once it becomes watchable, which is what
 * turns its requests to SOLVED and notifies everyone who asked for it.
 */
import { db, save, uid, type RequestRow } from '$lib/server/db';
import type { Anime } from '$lib/server/store';
import { availability } from '$lib/server/availability';
import { notify } from '$lib/server/notify';
import { searchCatalog } from '$lib/server/search-catalog';

export type RequestSort = 'most' | 'recent' | 'waiting' | 'az';

/** `ten-count-8bsw3z` → `8bsw3z`, the short id the API returns. */
export const shortId = (animeId: string): string => {
	const parts = animeId.split('-');
	return parts.length > 1 ? parts[parts.length - 1] : animeId;
};

export interface PoolEntry {
	anime_id: string;
	short_id: string;
	anilist_id: number;
	title: string;
	title_romaji: string;
	cover: string;
	format: string;
	year: number;
	count: number;
	rank: number;
	first_requested_at: string;
	last_requested_at: string;
	requested: boolean;
}

const rowAnimeId = (row: RequestRow): string =>
	row.anime_id ||
	row.title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** Only PENDING counts as open; an admin closing a row also takes it out of the pool. */
const pendingRows = (): RequestRow[] => db().requests.filter((r) => r.status === 'PENDING');

/** Every pending request grouped by title, ranked by queue size. */
export function pool(sort: RequestSort = 'most', q = ''): PoolEntry[] {
	const groups = new Map<string, RequestRow[]>();
	for (const row of pendingRows()) {
		const id = rowAnimeId(row);
		const bucket = groups.get(id);
		if (bucket) bucket.push(row);
		else groups.set(id, [row]);
	}
	const catalog = searchCatalog().anime;
	const byId = new Map(catalog.map((a) => [a.anime_id, a]));
	const entries: PoolEntry[] = [];
	for (const [anime_id, rows] of groups) {
		const anime = byId.get(anime_id);
		const first = rows.reduce((a, b) => (a.created_at < b.created_at ? a : b));
		const last = rows.reduce((a, b) => (a.created_at > b.created_at ? a : b));
		entries.push({
			anime_id,
			short_id: shortId(anime_id),
			anilist_id: anime?.anilist_id ?? rows[0].anilist_id ?? 0,
			title: anime?.title.english || rows[0].title,
			title_romaji: anime?.title.romaji || rows[0].title,
			cover: anime?.cover_image.large || rows[0].cover || '',
			format: anime?.format || rows[0].format || 'TV',
			year: anime?.season_year || rows[0].year || 0,
			count: rows.length,
			rank: 0,
			first_requested_at: first.created_at,
			last_requested_at: last.created_at,
			requested: false
		});
	}
	entries.sort(
		(a, b) => b.count - a.count || a.first_requested_at.localeCompare(b.first_requested_at)
	);
	entries.forEach((entry, index) => (entry.rank = index + 1));
	if (sort === 'recent')
		entries.sort((a, b) => b.last_requested_at.localeCompare(a.last_requested_at));
	if (sort === 'waiting')
		entries.sort((a, b) => a.first_requested_at.localeCompare(b.first_requested_at));
	if (sort === 'az') entries.sort((a, b) => a.title.localeCompare(b.title));
	if (q) {
		const needle = q.toLowerCase();
		return entries.filter((e) => `${e.title} ${e.title_romaji}`.toLowerCase().includes(needle));
	}
	return entries;
}

export function poolTotals(): { pending: number; titles: number } {
	const rows = pendingRows();
	return { pending: rows.length, titles: new Set(rows.map(rowAnimeId)).size };
}

/** A member's own requests, in the shape the API returns: a bare array. */
export function myRequests(userId: string) {
	return db()
		.requests.filter((r) => r.user_id === userId)
		.map((r) => ({
			userId: r.user_id,
			animeId: shortId(rowAnimeId(r)),
			status: r.status,
			createdAt: r.created_at,
			...(r.solved_at ? { solvedAt: r.solved_at } : {})
		}));
}

export function requestState(animeId: string, userId?: string | null) {
	const rows = db().requests.filter((r) => rowAnimeId(r) === animeId && r.status === 'PENDING');
	const entry = pool('most').find((e) => e.anime_id === animeId);
	const mine = userId ? rows.find((r) => r.user_id === userId) : undefined;
	const dayAgo = Date.now() - 24 * 60 * 60 * 1000;
	return {
		requested: Boolean(mine),
		request_rank: entry?.rank ?? 0,
		request_count: rows.filter((r) => Date.parse(r.created_at) >= dayAgo).length,
		total: entry?.count ?? 0
	};
}

/** Idempotent: asking twice returns the row you already have. */
export function addRequest(user: { id: string; username: string }, anime: Anime) {
	const existing = db().requests.find(
		(r) => r.user_id === user.id && rowAnimeId(r) === anime.anime_id && r.status === 'PENDING'
	);
	if (existing) {
		const state = requestState(anime.anime_id, user.id);
		return {
			userId: user.id,
			animeId: shortId(anime.anime_id),
			status: existing.status,
			createdAt: existing.created_at,
			requestRank: state.request_rank,
			requestCount: state.request_count
		};
	}
	const row: RequestRow = {
		id: uid(8),
		user_id: user.id,
		anime_id: anime.anime_id,
		anilist_id: anime.anilist_id,
		title: anime.title.english || anime.title.romaji,
		cover: anime.cover_image.large,
		format: anime.format,
		year: anime.season_year,
		status: 'PENDING',
		created_at: new Date().toISOString()
	};
	db().requests.push(row);
	save();
	const state = requestState(anime.anime_id, user.id);
	return {
		userId: user.id,
		animeId: shortId(anime.anime_id),
		status: row.status,
		createdAt: row.created_at,
		requestRank: state.request_rank,
		requestCount: state.request_count
	};
}

/**
 * Titles become available on their own once an episode is playable. Running this
 * after the catalogue refreshes closes the loop: requests turn SOLVED and the
 * people who asked are told the title landed.
 */
export function settleRequests(): { solved: string[] } {
	const solved: string[] = [];
	const byId = new Map(searchCatalog().anime.map((a) => [a.anime_id, a]));
	for (const row of db().requests) {
		if (row.status === 'SOLVED') continue;
		const animeId = rowAnimeId(row);
		const anime = byId.get(animeId);
		if (!anime) continue;
		if (!availability(anime).canWatch) continue;
		row.status = 'SOLVED';
		row.solved_at = new Date().toISOString();
		solved.push(animeId);
		notify(
			row.user_id,
			'anime',
			`${anime.title.english || anime.title.romaji} is here`,
			'The title you requested is now available to watch.',
			`/anime/${animeId}`,
			anime.cover_image.large || null
		);
	}
	if (solved.length) save();
	return { solved: [...new Set(solved)] };
}
