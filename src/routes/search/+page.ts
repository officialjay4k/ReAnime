import type { PageLoad } from './$types';

// The menus speak the reference's short ratings while the catalogue indexes AniList's
// long names, so a link, a bookmark or the sidebar radios would otherwise miss every row.
const RATING_LONG: Record<string, string> = {
	G: 'G - All Ages',
	PG: 'PG - Children',
	'PG-13': 'PG-13 - Teens 13 or older',
	'R-17+': 'R - 17+ (violence & profanity)',
	'R+': 'R+ - Mild Nudity',
	RX: 'Rx - Hentai'
};

const normalizeRating = (value: string) =>
	value
		.split(',')
		.map((part) => {
			const short = part.startsWith('!') ? part.slice(1) : part;
			const long = RATING_LONG[short] ?? short;
			return part.startsWith('!') ? `!${long}` : long;
		})
		.join(',');

// Toggling any filter re-runs this loader, so the heavy shared payloads (the
// facet vocabulary and the three entity pickers' opening lists) are cached
// briefly per isolate instead of being refetched on every click, and search
// responses are cached by query string so back-and-forth toggles are instant.
// These are catalogue reads, so a short TTL cannot show stale user data.
const SEARCH_TTL = 60_000;
const BUNDLE_TTL = 120_000;
const searchCache = new Map<string, { at: number; payload: any }>();
let bundleCache: { at: number; bundle: any } | null = null;

async function getSearch(fetchFn: typeof fetch, qs: string) {
	const hit = searchCache.get(qs);
	if (hit && Date.now() - hit.at < SEARCH_TTL) return hit.payload;
	const payload = await fetchFn(`/api/v1/search?${qs}`)
		.then(async (r) => (r.ok ? await r.json() : null))
		.catch(() => null);
	const finalPayload = payload ?? { results: [], total: 0, limit: 20, offset: 0 };
	if (searchCache.size >= 40) searchCache.delete(searchCache.keys().next().value as string);
	searchCache.set(qs, { at: Date.now(), payload: finalPayload });
	return finalPayload;
}

async function getBundle(fetchFn: typeof fetch) {
	if (bundleCache && Date.now() - bundleCache.at < BUNDLE_TTL) return bundleCache.bundle;
	const [config, facets, studios, staff, characters] = await Promise.all([
		fetchFn('/api/v1/site/config')
			.then((r) => r.json())
			.catch(() => null),
		// The pickers read their vocabulary from the facets call.
		fetchFn('/api/v1/search?facets=true&limit=0')
			.then((r) => r.json())
			.catch(() => null),
		// The three free-text pickers open on the catalogue's own most-used names, so a
		// reader sees real studios rather than an empty list until they type.
		fetchFn('/api/v1/search/facets/studios?limit=120')
			.then((r) => r.json())
			.catch(() => null),
		fetchFn('/api/v1/search/facets/staff?limit=120')
			.then((r) => r.json())
			.catch(() => null),
		fetchFn('/api/v1/search/facets/characters?limit=120')
			.then((r) => r.json())
			.catch(() => null)
	]);
	const bundle = { config, facets, studios, staff, characters };
	bundleCache = { at: Date.now(), bundle };
	return bundle;
}

export const load: PageLoad = async ({ fetch, url }) => {
	const qs = url.searchParams.toString();
	const q = new URLSearchParams(qs);
	if (q.has('rating')) q.set('rating', normalizeRating(q.get('rating') ?? ''));
	if (!q.has('limit')) q.set('limit', '36');
	if (!q.has('offset')) {
		// Links carry `?page=N`; the endpoint pages by offset.
		const page = Math.max(1, Number(q.get('page') ?? 1) || 1);
		q.set('offset', String((page - 1) * Number(q.get('limit'))));
	}
	const [payload, bundle] = await Promise.all([getSearch(fetch, q.toString()), getBundle(fetch)]);
	const { config, facets, studios, staff, characters } = bundle;
	const limit = payload.limit || 20;
	const counts = facets?.facets ?? {};
	return {
		...payload,
		data: payload.results ?? [],
		page: Math.floor((payload.offset ?? 0) / limit) + 1,
		totalPages: Math.max(1, Math.ceil((payload.total ?? 0) / limit)),
		config,
		facets: counts,
		filters: {
			genres: Object.keys(counts.genres ?? {}),
			tags: Object.keys(counts.tags ?? {}),
			characters: characters?.values ?? [],
			staff: staff?.values ?? [],
			studios: studios?.values ?? []
		}
	};
};
