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
	const [res, config, facets, studios, staff, characters] = await Promise.all([
		fetch(`/api/v1/search?${q.toString()}`).catch(() => null),
		fetch('/api/v1/site/config')
			.then((r) => r.json())
			.catch(() => null),
		// The original's pickers read their vocabulary from the facets call.
		fetch('/api/v1/search?facets=true&limit=0')
			.then((r) => r.json())
			.catch(() => null),
		// The three free-text pickers open on the catalogue's own most-used names, so a
		// reader sees real studios rather than an empty list until they type.
		fetch('/api/v1/search/facets/studios?limit=120')
			.then((r) => r.json())
			.catch(() => null),
		fetch('/api/v1/search/facets/staff?limit=120')
			.then((r) => r.json())
			.catch(() => null),
		fetch('/api/v1/search/facets/characters?limit=120')
			.then((r) => r.json())
			.catch(() => null)
	]);
	const payload =
		res && res.ok ? await res.json() : { results: [], total: 0, limit: 20, offset: 0 };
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
