import { loadSnapshot } from '$lib/server/data-blobs';

import type { Cookies } from '@sveltejs/kit';
import catalogData from '../../../data/catalog.json';
import slugAliases from '../../../data/slug-aliases.json';
import extraAnimeData from '../../../data/v1-extra-anime.json';
import { db, save, uid, levelFromXp, type User } from '$lib/server/db';
import { countersFor, searchCatalog } from '$lib/server/search-catalog';
import { animeHas } from '$lib/server/filters';
import { getSession } from '$lib/server/upstash';
import {
	cachedSession,
	cachedSessionAge,
	SESSION_CACHE_MS,
	sessionIdentity,
	sessionRowCount,
	sessionReads,

	persistSession,
	readSession,
	deleteSession as deleteSessionRow,
	forgetSession
} from '$lib/server/session-store';

export interface Anime {
	anime_id: string;
	anilist_id: number;
	mal_id: number;
	title: { english: string; native: string; romaji: string; user_preferred: string };
	description: string;
	cover_image: { color: string; extra_large: string; large: string; medium: string };
	banner_image: string;
	clearart: string;
	external_links?: { id?: number; site?: string; url?: string; type?: string; language?: string }[];
	trailer?: { id?: string; site?: string; thumbnail?: string } | null;
	format: string;
	status: string;
	raw_status: string;
	genres: string[];
	season: string;
	season_year: number;
	episodes: number;
	duration: string;
	subbed: number;
	dubbed: number;
	average_score: number;
	mal_score: number;
	popularity: number;
	rating: string;
	can_watch: boolean;
	can_request: boolean;
	studios: string[];
	next_airing: { episode: number; airing_at: string } | null;
}

interface Snapshot {
	generated_at: string;
	source: string;
	anime: Anime[];
	buckets: Record<string, { anime_id: string; rank: number }[]>;
}

let snapshot: Snapshot | null = null;

/**
 * The catalogue was assembled from two capture passes, so a handful of titles
 * arrive twice. A keyed `{#each}` block throws on a repeated `anime_id`, and in
 * a production build that kills hydration and leaves the page blank, so collapse
 * the duplicates here and keep the record that knows about the later airing.
 */
const dedupe = (rows: Anime[]): Anime[] => {
	const kept = new Map<string, Anime>();
	for (const row of rows) {
		const seen = kept.get(row.anime_id);
		if (!seen) {
			kept.set(row.anime_id, row);
			continue;
		}
		const seenEpisode = Number(seen.next_airing?.episode ?? 0);
		const rowEpisode = Number(row.next_airing?.episode ?? 0);
		kept.set(row.anime_id, rowEpisode > seenEpisode ? { ...seen, ...row } : { ...row, ...seen });
	}
	return [...kept.values()];
};

export function catalog(): Snapshot {
	if (!snapshot) {
		const data = catalogData as unknown as Snapshot;
		snapshot = { ...data, anime: dedupe(data.anime).map(withCapturedCounters) };
	}
	return snapshot;
}

/**
 * The curated home snapshot was captured before the full catalogue, and its
 * episode counters disagree with it (One Piece: 324 against the 1 164 rows that
 * actually carry a dub). Where the full snapshot knows the title its counters win,
 * so a card and the watch page cannot contradict each other.
 */
function withCapturedCounters(anime: Anime): Anime {
	const fresh = countersFor(anime.anime_id);
	if (!fresh) return anime;
	return {
		...anime,
		subbed: fresh.subbed || anime.subbed,
		dubbed: fresh.dubbed || anime.dubbed,
		episodes: anime.episodes || fresh.episodes
	};
}

let indexCache: Map<string, Anime> | null = null;

/**
 * Titles that exist only because a migrated v1 watchlist or comment names them.
 * They stay out of `catalog()` so they never leak into home or search, but a
 * card, a profile row and a watch link all resolve through `byId`/`resolveAnime`.
 */
let extraIndex: Map<string, Anime> | null = null;
let extraByAnilist: Map<number, Anime> | null = null;
const extraAnime = () => {
	if (!extraIndex) {
		const rows = extraAnimeData as unknown as Anime[];
		extraIndex = new Map(rows.map((a) => [a.anime_id, a]));
		extraByAnilist = new Map(rows.map((a) => [a.anilist_id, a]));
	}
	return extraIndex;
};

export const byId = (id: string): Anime | undefined => {
	if (!indexCache) indexCache = new Map(catalog().anime.map((a) => [a.anime_id, a]));
	return indexCache.get(id) ?? extraAnime().get(id);
};

const slugify = (value: string) =>
	value
		.toLowerCase()
		.normalize('NFKD')
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '');

/** Resolves a route slug the way the original site does: the full catalog id, a
 *  prefix of it, or a slugified title all address the same anime. */
export const resolveAnime = (slug: string): Anime | undefined => {
	const exact = byId(slug);
	if (exact) return exact;
	if (/^\d+$/.test(slug)) {
		extraAnime();
		const byAnilist = catalog().anime.find((a) => String(a.anilist_id ?? '') === slug) ?? extraByAnilist?.get(Number(slug));
		if (byAnilist) return byAnilist;
	}
	const mapped = (slugAliases as Record<string, string>)[slug];
	if (mapped) return byId(mapped);
	const all = catalog().anime;
	const needle = slug.toLowerCase();
	// A stem can name several seasons, and the first one in catalogue order is as likely to be
	// the one nobody has aired yet; a page with no episodes is worse than an older season.
	const released = (list: Anime[]) => list.find((a) => a.status !== 'Not yet aired') ?? list[0];
	const prefixed = released(all.filter((a) => a.anime_id.toLowerCase().startsWith(needle + '-')));
	if (prefixed) return prefixed;
	// Upstream ids carry a random base36 suffix (`one-piece-xamk74`); ours differ, so an
	// id copied from the original site still resolves through its base slug. The title is
	// checked before the id prefix, because a stem like `dandadan` prefixes every later season.
	const base = needle.replace(/-[a-z0-9]{6}$/i, '');
	const titled =
		all.find((a) => slugify(a.title.english ?? '') === base) ??
		all.find((a) => slugify(a.title.romaji) === base) ??
		all.find((a) => slugify(a.title.user_preferred) === base);
	if (titled) return titled;
	const byBase = released(all.filter((a) => a.anime_id.toLowerCase().startsWith(base + '-')));
	if (byBase) return byBase;
	const target = slugify(slug);
	return (
		all.find((a) => slugify(a.title.english ?? '') === target) ??
		all.find((a) => slugify(a.title.romaji) === target) ??
		all.find((a) => slugify(a.title.user_preferred) === target)
	);
};

const score = (a: Anime) => a.average_score || a.mal_score || 0;
const startYear = (a: Anime) => a.season_year || 0;

const derive = (name: string, limit: number): Anime[] => {
	const sorted = [...catalog().anime];
	switch (name) {
		case 'top_rated':
			sorted.sort((a, b) => score(b) - score(a) || (b.popularity ?? 0) - (a.popularity ?? 0));
			break;
		case 'latest':
		case 'seasonal':
			sorted.sort(
				(a, b) => startYear(b) - startYear(a) || (b.popularity ?? 0) - (a.popularity ?? 0)
			);
			break;
		case 'upcoming':
			sorted.sort(
				(a, b) => startYear(a) - startYear(b) || (a.popularity ?? 0) - (b.popularity ?? 0)
			);
			break;
		default:
			sorted.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
	}
	return sorted.slice(0, limit);
};

const rowsFor = (name: string, limit: number): Anime[] =>
	(catalog().buckets[name] ?? [])
		.slice(0, limit * 2)
		.map((r) => byId(r.anime_id) ?? resolveAnime(r.anime_id))
		.filter((a): a is Anime => Boolean(a))
		.slice(0, limit);

export const bucket = (name: string, limit = 12): Anime[] => {
	const rows = rowsFor(name, limit);
	return rows.length ? rows : derive(name, limit);
};

export const ranked = (name: string, limit = 10) =>
	bucket(name, limit).map((a, i) => ({ ...a, rank: i + 1 }));

const splitList = (value: string): string[] =>
	value
		.split(',')
		.map((v) => v.trim())
		.filter(Boolean);

export interface SearchOpts {
	genre?: string;
	tag?: string;
	character?: string;
	staff?: string;
	year?: string;
	format?: string;
	status?: string;
	season?: string;
	country?: string;
	audio?: string;
	rating?: string;
	studio?: string;
	sort?: string;
	/** Lowercased staff name -> catalogue ids, resolved from AniList credits. */
	staffCredits?: Map<string, Set<string>>;
}

function relevance(a: Anime, q: string): number {
	const titles = [
		...new Set(
			[a.title.english, a.title.romaji, a.title.user_preferred, a.title.native]
				.filter(Boolean)
				.map((t) => fold(String(t)))
				.filter(Boolean)
		)
	];
	const squeezed = squeeze(q);
	const qCollapsed = collapse(squeezed);
	let best = 0;
	for (const t of titles) {
		const initials = t
			.split(' ')
			.map((w) => w[0] ?? '')
			.join('');
		if (t === q) best = Math.max(best, 6);
		else if (squeeze(t) === squeezed) best = Math.max(best, 5);
		else if (initials && collapse(initials) === qCollapsed) best = Math.max(best, 5);
		else if (t.startsWith(q)) best = Math.max(best, 4);
		else if (squeezeHits(t, squeezed)) best = Math.max(best, 3);
		else if (initials.startsWith(qCollapsed)) best = Math.max(best, 2);
		else if (t.split(/\s+/).some((w) => w.startsWith(q))) best = Math.max(best, 2);
		else if (t.includes(q)) best = Math.max(best, 1);
	}
	return best;
}

const fold = (s: string) =>
	s
		.normalize('NFD')
		.replace(/[\u0300-\u036f]/g, '')
		.toLowerCase()
		.replace(/[×✕⨯]/g, ' x ')
		.replace(/&/g, ' and ')
		.replace(/[^a-z0-9]+/g, ' ')
		.trim();

/** "jjk" is how people type "Jujutsu Kaisen": collapse doubled letters on both sides. */
const collapse = (s: string) => s.replace(/(.)\1+/g, '$1');

interface SearchRow {
	anime: Anime;
	hay: string;
	/** Each title with its spaces squeezed out, so "rezero" finds "Re:ZERO". */
	compacts: string[];
	acronym: string;
	titles: string[];
}

let searchIndex: SearchRow[] | null = null;

const squeeze = (s: string) => s.replace(/ /g, '');

/**
 * A squeezed query only counts when it starts on a word boundary; without that
 * "rezero" matches the "…mamore zero…" seam inside a single title.
 */
const squeezeHits = (title: string, q: string): boolean => {
	const squeezed = squeeze(title);
	let offset = 0;
	for (const word of title.split(' ')) {
		if (squeezed.startsWith(q, offset)) return true;
		offset += word.length;
	}
	return false;
};

const index = (): SearchRow[] => {
	if (!searchIndex) {
		searchIndex = searchCatalog().anime.map((anime) => {
			const titles = [
				...new Set(
					[anime.title.english, anime.title.romaji, anime.title.user_preferred, anime.title.native]
						.filter(Boolean)
						.map((t) => fold(String(t)))
						.filter(Boolean)
				)
			];
			const hay = [...titles, ...(anime.studios ?? []).map(fold)].join(' ');
			const acronym = titles
				.map((t) =>
					t
						.split(' ')
						.map((w) => w[0] ?? '')
						.join('')
				)
				.join(' ');
			return { anime, hay, compacts: titles.map(squeeze), acronym, titles };
		});
	}
	return searchIndex;
};

/**
 * A query that misses the catalogue is usually a typo rather than a title we do not
 * have ("attaco on tatain"), so each word is corrected against the words the titles
 * are built from, within a small edit budget, and the search runs again only when a
 * correction actually changed something.
 */
let vocabularyCache: Set<string> | null = null;
const vocabulary = (): Set<string> => {
	if (!vocabularyCache) {
		vocabularyCache = new Set<string>();
		for (const row of index())
			for (const title of row.titles)
				for (const word of title.split(' ')) if (word.length >= 3) vocabularyCache.add(word);
	}
	return vocabularyCache;
};

/** Levenshtein distance, abandoned as soon as it is known to exceed `max`. */
const distance = (a: string, b: string, max: number): number => {
	if (Math.abs(a.length - b.length) > max) return max + 1;
	let prev = Array.from({ length: b.length + 1 }, (_, i) => i);
	for (let i = 1; i <= a.length; i++) {
		const row = [i];
		let best = i;
		for (let j = 1; j <= b.length; j++) {
			const cost = a[i - 1] === b[j - 1] ? 0 : 1;
			const value = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + cost);
			row.push(value);
			if (value < best) best = value;
		}
		if (best > max) return max + 1;
		prev = row;
	}
	return prev[b.length];
};

const spell = (word: string): string => {
	if (word.length < 3) return word;
	const words = vocabulary();
	if (words.has(word)) return word;
	const max = word.length >= 6 ? 2 : 1;
	let best = word;
	let bestDistance = max + 1;
	for (const candidate of words) {
		if (Math.abs(candidate.length - word.length) > max) continue;
		const d = distance(word, candidate, bestDistance - 1);
		if (d < bestDistance) {
			bestDistance = d;
			best = candidate;
			if (d === 0) break;
		}
	}
	return best;
};

const matchTitles = (q: string): Anime[] => {
	const squeezed = squeeze(q);
	return index()
		.filter(({ hay, compacts, acronym }) => {
			if (!q) return true;
			const words = q.split(' ');
			if (words.every((w) => hay.includes(w))) return true;
			// "rezero", "onepiece": the query with its spaces squeezed out.
			if (words.length === 1 && compacts.some((c) => squeezeHits(c, squeezed))) return true;
			if (words.length > 1 && compacts.some((c) => c.includes(squeezed))) return true;
			// "aot", "hxh", "jjk": the initials of the title. Collapsing letter
			// runs is loose, so only short queries get this path.
			const initials = acronym.split(' ');
			const short = squeezed.length <= 5;
			if (
				words.length === 1 &&
				short &&
				initials.some((a) => a && collapse(a) === collapse(squeezed))
			)
				return true;
			return short && words.every((w) => w.length <= 4 && initials.some((a) => a.startsWith(w)));
		})
		.map((r) => r.anime);
};

/**
 * A search that misses every word still has to answer.
 *
 * The reference finds 195 titles for "atac on tian" and one for a line of
 * keyboard mash, because it matches any word it recognises and then falls back
 * to whatever is closest by letter. Two passes do the same here: a corrected
 * word may match on its own, and when even that misses, the titles sharing the
 * most three-letter runs with the query come back as the closest things the
 * catalogue holds.
 */
const tokenHits = (q: string): Anime[] => {
	const words = q
		.split(' ')
		.map(spell)
		.filter((w) => w.length >= 3);
	if (!words.length) return [];
	return index()
		.filter(({ hay }) => words.some((w) => hay.includes(w)))
		.map((r) => r.anime);
};

const grams = (s: string): Set<string> => {
	const out = new Set<string>();
	const squeezed = squeeze(s);
	for (let i = 0; i + 3 <= squeezed.length; i++) out.add(squeezed.slice(i, i + 3));
	return out;
};

const closest = (q: string, size = 12): Anime[] => {
	const wanted = grams(q);
	if (!wanted.size) return [];
	return index()
		.map((row) => {
			let shared = 0;
			for (const g of grams(row.hay)) if (wanted.has(g)) shared++;
			return { anime: row.anime, shared };
		})
		.filter((hit) => hit.shared > 0)
		.sort((a, b) => b.shared - a.shared)
		.slice(0, size)
		.map((hit) => hit.anime);
};

export function search(query: string, opts: SearchOpts = {}): Anime[] {
	const q = fold(query);
	let hits = matchTitles(q);
	if (!hits.length && q) {
		const corrected = q.split(' ').map(spell).join(' ');
		if (corrected !== q) hits = matchTitles(corrected);
	}
	if (!hits.length && q) {
		hits = index()
			.filter(({ hay }) => q.split(' ').every((w) => hay.split(' ').some((t) => t.startsWith(w))))
			.map((r) => r.anime);
	}
	if (!hits.length && q) hits = tokenHits(q);
	if (!hits.length && q) hits = closest(q);
	/**
	 * A filter value may be negated with a leading `!`, e.g. `genre=Action,!Mecha`.
	 * Includes are ANDed, exclusions are ANDed as "does not carry".
	 */
	const splitNeg = (raw?: string) => {
		const inc: string[] = [];
		const exc: string[] = [];
		for (const value of splitList(raw ?? '')) {
			if (value.startsWith('!')) exc.push(value.slice(1));
			else inc.push(value);
		}
		return { inc, exc };
	};

	const genre = splitNeg(opts.genre);
	if (genre.inc.length || genre.exc.length) {
		const inc = genre.inc.map((g) => g.toLowerCase());
		const exc = genre.exc.map((g) => g.toLowerCase());
		hits = hits.filter((a) => {
			const names = a.genres.map((g) => g.toLowerCase());
			return inc.every((g) => names.includes(g)) && !exc.some((g) => names.includes(g));
		});
	}

	const tag = splitNeg(opts.tag);
	if (tag.inc.length || tag.exc.length) {
		hits = hits.filter(
			(a) =>
				animeHas(a.anime_id, 'tag', tag.inc) &&
				tag.exc.every((value) => !animeHas(a.anime_id, 'tag', [value]))
		);
	}

	const character = splitNeg(opts.character);
	if (character.inc.length || character.exc.length) {
		hits = hits.filter(
			(a) =>
				animeHas(a.anime_id, 'character', character.inc) &&
				character.exc.every((value) => !animeHas(a.anime_id, 'character', [value]))
		);
	}

	const staff = splitNeg(opts.staff);
	if (staff.inc.length || staff.exc.length) {
		const resolved = opts.staffCredits;
		// A name resolved upstream answers for the whole catalogue; one that did not
		// falls back to the detail snapshot for that name alone.
		const has = (a: Anime, value: string) => {
			// Both sources are real credits: the harvested index covers the whole
			// catalogue, the live upstream list is complete for one person, so the
			// answer is their union.
			if (animeHas(a.anime_id, 'staff', [value])) return true;
			return resolved?.get(value.toLowerCase())?.has(a.anime_id) ?? false;
		};
		hits = hits.filter(
			(a) => staff.inc.every((value) => has(a, value)) && staff.exc.every((value) => !has(a, value))
		);
	}

	const year = splitNeg(opts.year);
	if (year.inc.length || year.exc.length) {
		hits = hits.filter(
			(a) =>
				(!year.inc.length || year.inc.includes(String(a.season_year))) &&
				!year.exc.includes(String(a.season_year))
		);
	}

	const season = splitNeg(opts.season);
	if (season.inc.length || season.exc.length) {
		const inc = season.inc.map((v) => v.toUpperCase());
		const exc = season.exc.map((v) => v.toUpperCase());
		hits = hits.filter((a) => {
			const value = String(a.season).toUpperCase();
			return (!inc.length || inc.includes(value)) && !exc.includes(value);
		});
	}

	const format = splitNeg(opts.format);
	if (format.inc.length || format.exc.length) {
		const norm = (v: string) => v.toLowerCase().replace(/[\s_-]/g, '');
		const inc = format.inc.map(norm);
		const exc = format.exc.map(norm);
		hits = hits.filter((a) => {
			const value = norm(a.format);
			return (!inc.length || inc.includes(value)) && !exc.includes(value);
		});
	}

	const status = splitNeg(opts.status);
	if (status.inc.length || status.exc.length) {
		const norm = (v: string) => v.toUpperCase().replace(/[\s-]/g, '_');
		const inc = status.inc.map(norm);
		const exc = status.exc.map(norm);
		hits = hits.filter((a) => {
			const value = norm(a.raw_status);
			return (!inc.length || inc.includes(value)) && !exc.includes(value);
		});
	}

	const studio = splitNeg(opts.studio);
	if (studio.inc.length || studio.exc.length) {
		const has = (a: Anime, value: string) =>
			animeHas(a.anime_id, 'studio', [value]) ||
			(a.studios ?? []).some((x) => x.toLowerCase() === value.toLowerCase());
		hits = hits.filter(
			(a) =>
				studio.inc.every((value) => has(a, value)) && studio.exc.every((value) => !has(a, value))
		);
	}

	const audio = splitNeg(opts.audio);
	if (audio.inc.length || audio.exc.length) {
		const matches = (a: Anime, mode: string) => {
			const v = mode.toLowerCase();
			return v === 'dub' ? a.dubbed > 0 : v === 'sub' ? a.subbed > 0 : a.subbed > 0 && a.dubbed > 0;
		};
		hits = hits.filter(
			(a) => audio.inc.every((v) => matches(a, v)) && audio.exc.every((v) => !matches(a, v))
		);
	}

	const rating = splitNeg(opts.rating);
	if (rating.inc.length || rating.exc.length) {
		const norm = (v: string) => v.toUpperCase().replace(/[\s_-]/g, '');
		const inc = rating.inc.map(norm);
		const exc = rating.exc.map(norm);
		hits = hits.filter((a) => {
			const value = norm(String(a.rating ?? ''));
			return (!inc.length || inc.includes(value)) && !exc.includes(value);
		});
	}

	if (opts.country) {
		// The snapshot carries no countryOfOrigin; every seeded entry is AniList's
		// default (Japan), so only JP matches.
		hits = opts.country.toUpperCase() === 'JP' ? hits : [];
	}
	switch (opts.sort) {
		// Only `<field>_<dir>` is honoured, and only for score, popularity and year:
		// measured on the reference, `sort=title`, `sort=az`, `sort=newest` and the bare
		// `sort=score` all answer with the plain catalogue order.
		case 'score_desc':
			return [...hits].sort(
				(a, b) => b.average_score - a.average_score || b.popularity - a.popularity
			);
		case 'score_asc':
			return [...hits].sort(
				(a, b) => a.average_score - b.average_score || a.popularity - b.popularity
			);
		case 'year_desc':
			return [...hits].sort((a, b) => b.season_year - a.season_year);
		case 'year_asc':
			return [...hits].sort((a, b) => a.season_year - b.season_year);
		case 'popularity_desc':
			return [...hits].sort((a, b) => b.popularity - a.popularity);
		case 'popularity_asc':
			return [...hits].sort((a, b) => a.popularity - b.popularity);
		default:
			// Browsing keeps the catalogue's own popularity order; a query is ranked
			// by relevance, then by the tighter title (for "one", ONE PIECE outranks
			// the longer One-Punch Man).
			if (!q) return hits;
			return [...hits].sort(
				(a, b) =>
					relevance(b, q) - relevance(a, q) ||
					b.popularity - a.popularity ||
					a.title.user_preferred.length - b.title.user_preferred.length
			);
	}
}

let mirrored: Record<string, any[]> | null = null;

/** Episode lists mirrored from the original watch route, keyed by anime id. */
function mirroredEpisodes(): Record<string, any[]> {
	if (mirrored === null) {
		try {
			mirrored = loadSnapshot<Record<string, any[]>>('episodes-full.json.gz');
		} catch (err) {
			// Left uncached: a failure here must not leave this instance with no episodes.
			console.error('[store] episodes-full load failed:', (err as Error).message);
			return {};
		}
	}
	return mirrored;
}

let metaMap: Record<string, { season: number; episodes: any[] }> | null = null;

/** Per-episode titles, synopses, air dates and stills pulled from TMDB. */
function episodeMeta(): Record<string, { season: number; episodes: any[] }> {
	if (metaMap === null) {
		try {
			metaMap =
				loadSnapshot<Record<string, { season: number; episodes: any[] }>>('episodes-meta.json.gz');
		} catch (err) {
			console.error('[store] episodes-meta load failed:', (err as Error).message);
			return {};
		}
	}
	return metaMap;
}

/** Episodes come from the mirrored list, else synthesised in the same shape. */
export function episodesFor(anime: Anime) {
	const thumbnail = anime.banner_image || anime.cover_image.large;
	// Callers can hand in a trimmed record (the detail payload drops the counter), so
	// read the dub count from the catalogue. The mirrored counter overshoots the
	// episode count, so it is read as "how many episodes carry a dub".
	// Not clamped to `anime.episodes`: an airing show reports a total of 0 while its
	// dub rows already exist, and clamping turned a real count into none.
	const dubbed = byId(anime.anime_id)?.dubbed ?? anime.dubbed ?? 0;
	// The mirrored rows carry their own per-episode flags; the counter is only the
	// fallback for lists that arrived without them.
	const hasDub = (number: number, flag: unknown) =>
		typeof flag === 'boolean' ? flag : dubbed > 0 && number <= dubbed;
	const source = mirroredEpisodes()[anime.anime_id];
	const meta = episodeMeta()[anime.anime_id];
	const metaFor = (number: number) => meta?.episodes?.find((ep) => ep.number === number) ?? null;
	const now = Date.now();
	if (source?.length) {
		return source.map((ep) => {
			const extra = metaFor(ep.number);
			return {
				episode_id: ep.episodeId ?? String(ep.number),
				number: ep.number,
				title: ep.title ?? extra?.title ?? `Episode ${ep.number}`,
				description: extra?.description ?? null,
				thumbnail: extra?.thumbnail ?? thumbnail,
				duration: 24 * 60,
				aired_at: ep.aired ?? extra?.aired ?? null,
				filler: Boolean(ep.filler),
				recap: Boolean(ep.recap),
				sub: ep.subbed !== false,
				dub: hasDub(ep.number, ep.dubbed)
			};
		});
	}
	if (meta?.episodes?.length) {
		// The original only lists episodes that have aired, so a season mid-run
		// shows the weeks so far rather than the whole order.
		return meta.episodes
			.filter((ep) => !ep.aired || Date.parse(ep.aired) <= now)
			.map((ep) => ({
				episode_id: String(ep.number),
				number: ep.number,
				title: ep.title ?? `Episode ${ep.number}`,
				description: ep.description ?? null,
				thumbnail: ep.thumbnail ?? thumbnail,
				duration: 24 * 60,
				aired_at: ep.aired ?? null,
				filler: false,
				recap: false,
				sub: true,
				dub: hasDub(ep.number, undefined)
			}));
	}
	const total = anime.episodes || 12;
	return Array.from({ length: total }, (_, i) => {
		const number = i + 1;
		return {
			episode_id: String(number),
			number,
			title: `Episode ${number}`,
			thumbnail,
			duration: 24 * 60,
			aired_at: new Date(Date.now() - (total - number) * 7 * 86400000).toISOString(),
			filler: false,
			recap: false,
			sub: true,
			// Nothing captured for this title, so the catalogue counter is the only claim
			// that can be made, and nothing is invented beyond it.
			dub: hasDub(number, undefined)
		};
	});
}

let airingMap: Record<string, { episode: number; airing_at: string }[]> | null = null;

/** Upcoming air times per anime, mirrored from AniList's airing schedule. */
export function nextAiring(animeId: string) {
	if (airingMap === null) {
		try {
			airingMap =
				loadSnapshot<Record<string, { episode: number; airing_at: string }[]>>('airing.json.gz');
		} catch (err) {
			console.error('[store] airing load failed:', (err as Error).message);
		}
	}
	const list = airingMap?.[animeId] ?? [];
	const now = Date.now();
	return list.find((entry) => Date.parse(entry.airing_at) > now) ?? null;
}

export const TOKEN_COOKIE = 'project_r_token';

export interface SessionUser {
	user: User;
	token: string;
}

/**
 * Where a cookie resolved, for /diag. A session that answers from a copy that no
 * longer exists upstream is the bug this has to be able to see.
 */
export async function sessionSource(cookies: Cookies): Promise<{
	token: boolean;
	in_document: boolean;
	in_redis: boolean | null;
	cached_age_ms: number | null;
	cache_ms: number;
	last_read_error: string | null;
	row_now: number | null;
	db: string | null;
	reads: { queries: number; hits: number; misses: number; lastAt: number; ago_ms: number | null };
}> {
	const token = cookies.get(TOKEN_COOKIE) ?? '';
	if (!token)
		return { token: false, in_document: false, in_redis: null, cached_age_ms: null, cache_ms: SESSION_CACHE_MS, last_read_error: sessionReads.lastError || null, row_now: null, db: null, reads: { ...sessionReads, ago_ms: sessionReads.lastAt ? Date.now() - sessionReads.lastAt : null } };
	let inRedis: boolean | null = null;
	const identity = await sessionIdentity();
	const rowNow = await sessionRowCount(token);
	try {
		inRedis = Boolean(await getSession(token));
	} catch {
		inRedis = null;
	}
	return {
		token: true,
		in_document: db().sessions.some((s) => s.token === token),
		in_redis: inRedis,
		cached_age_ms: cachedSessionAge(token),
		cache_ms: SESSION_CACHE_MS,
		last_read_error: sessionReads.lastError || null,
		row_now: rowNow,
		db: identity,
		reads: { ...sessionReads, ago_ms: sessionReads.lastAt ? Date.now() - sessionReads.lastAt : null }
	};
}

/** Which of the two answers `currentUser` would give, for the diagnostics header. */
export function authSource(cookies: Cookies): 'doc' | 'cache' | 'none' {
	const token = cookies.get(TOKEN_COOKIE);
	if (!token) return 'none';
	if (db().sessions.some((s) => s.token === token)) return 'doc';
	return cachedSession(token) ? 'cache' : 'none';
}

export function currentUser(cookies: Cookies): SessionUser | null {
	const token = cookies.get(TOKEN_COOKIE);
	if (!token) return null;
	const store = db();
	const session =
		store.sessions.find((s) => s.token === token) ??
		// The sign-in may have landed in another isolate. A session row the hook has
		// already pulled for this request is enough to answer with.
		cachedSession(token);
	if (!session) return null;
	const user = store.users.find((u) => u.id === session.user_id);
	if (!user) return null;
	// A ban takes effect on the next request, whatever cookie the account holds.
	if (user.banned) {
		if (user.ban_until && Date.parse(user.ban_until) <= Date.now()) {
			user.banned = false;
			user.ban_reason = '';
			user.ban_until = null;
		} else {
			return null;
		}
	}
	return { user, token };
}

export function createSession(userId: string): string {
	const token = `project_r_${uid(32)}`;
	db().sessions.push({ token, user_id: userId, created_at: new Date().toISOString() });
	save();
	return token;
}

export function destroySession(token: string): void {
	const store = db();
	store.sessions = store.sessions.filter((s) => s.token !== token);
	save();
	forgetSession(token);
}

/** A sign-in whose session row did not reach the database must not answer with a cookie. */
export class SessionWriteError extends Error {}

/**
 * Signs a member in and does not answer until the session is durable.
 *
 * The cookie may only leave together with a stored row: a fire-and-forget write is
 * how a sign-in answered 200 and the next request logged the member straight back
 * out. The row also goes into the document, so an isolate that never reads the
 * table still recognises the cookie.
 */
export async function createSessionDurable(userId: string): Promise<string> {
	const token = createSession(userId);
	const stored = await persistSession(token, userId);
	if (stored === 'failed') {
		// A cookie the next request cannot resolve is a sign-in that looked fine and undid
		// itself; answering with it is what produced a false welcome back.
		destroySession(token);
		throw new SessionWriteError('the session row could not be stored');
	}
	return token;
}

/** Signs a session out of every store, and waits for the delete. */
export async function destroySessionDurable(token: string): Promise<void> {
	destroySession(token);
	await deleteSessionRow(token);
}

/** Reads a session row this isolate has not seen, for the request hook. */
export const loadSession = readSession;


/**
 * Records a decision from `xp-award` and pays it. A refusal is still recorded, so
 * the history feed can explain why an action paid nothing.
 */
export function applyAward(user: User, decision: import('./xp-award').Decision): void {
	const store = db();
	if (!store.xp_awards) store.xp_awards = [];
	// The ledger check lives in xp-award, but two requests can both pass it before
	// either writes: the second one would pay twice. The key is the identity of the
	// payout, so it is enforced here, at the one place every payout goes through.
	if (decision.amount > 0) {
		const alreadyPaid = store.xp_awards.some(
			(row) => row.user_id === user.id && row.key === decision.key && row.amount > 0
		);
		if (alreadyPaid) {
			store.xp_awards.unshift({
				user_id: user.id,
				key: decision.key,
				amount: 0,
				reason: 'Already paid',
				at: new Date().toISOString()
			});
			if (store.xp_awards.length > 5000) store.xp_awards.length = 5000;
			save();
			return;
		}
	}
	store.xp_awards.unshift({
		user_id: user.id,
		key: decision.key,
		amount: decision.amount,
		reason: decision.reason,
		at: new Date().toISOString()
	});
	// The feed is a window, not an archive.
	if (store.xp_awards.length > 5000) store.xp_awards.length = 5000;
	if (decision.amount > 0) grantXp(user, decision.amount);
	else save();
}

export function applyAura(user: User, decision: import('./aura').AuraDecision): void {
	const store = db();
	if (!store.aura_awards) store.aura_awards = [];
	store.aura_awards.unshift({
		user_id: user.id,
		key: decision.key,
		amount: decision.amount,
		reason: decision.reason,
		at: new Date().toISOString()
	});
	if (store.aura_awards.length > 2000) store.aura_awards.length = 2000;
	if (decision.amount > 0) {
		user.selenite += decision.amount;
		user.seleniteEarned = (user.seleniteEarned ?? 0) + decision.amount;
	}
	save();
}

export const auraLedger = (userId: string): import('./aura').AuraRow[] =>
	(db().aura_awards ?? []).filter((row) => row.user_id === userId);

export const awardLedger = (userId: string): import('./xp-award').AwardRow[] =>
	(db().xp_awards ?? []).filter((row) => row.user_id === userId);

export function grantXp(user: User, amount: number): void {
	const before = user.level;
	user.xp += amount;
	const { level } = levelFromXp(user.xp);
	if (level > before) {
		user.level = level;
		db().level_events.push({
			user_id: user.id,
			level,
			title: TITLE_LADDER[Math.min(TITLE_LADDER.length - 1, Math.floor(level / 10))],
			at: new Date().toISOString()
		});
		db().notifications.unshift({
			id: uid(8),
			user_id: user.id,
			folder: 'system',
			title: `Level ${level}`,
			body: `You reached level ${level}.`,
			href: '/quests',
			created_at: new Date().toISOString(),
			read: false,
			image: null
		});
	}
	save();
}

export const TITLE_LADDER = [
	'Newcomer',
	'Binger',
	'Regular',
	'Devoted',
	'Veteran',
	'Otaku',
	'Legend',
	'Mythic',
	'Ascended',
	'Eternal'
];

export const RANKS = [
	{ name: 'Bronze', min: 1, color: '#cd7f32' },
	{ name: 'Silver', min: 10, color: '#c0c0c0' },
	{ name: 'Gold', min: 20, color: '#f5c542' },
	{ name: 'Platinum', min: 35, color: '#7fe3d4' },
	{ name: 'Diamond', min: 50, color: '#7fb2ff' },
	{ name: 'Master', min: 65, color: '#c084fc' },
	{ name: 'Legend', min: 80, color: '#ff7a45' }
];

export const rankFor = (level: number) =>
	[...RANKS].reverse().find((r) => level >= r.min) ?? RANKS[0];

export const titleFor = (level: number) =>
	TITLE_LADDER[Math.min(TITLE_LADDER.length - 1, Math.floor(level / 10))];
