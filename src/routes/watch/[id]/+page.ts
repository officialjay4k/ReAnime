import type { PageLoad } from './$types';

// The route still renders its full shell for ids the catalog cannot resolve, the
// same way upstream shows an empty card under an "Unknown Title" heading.
const unknownAnime = () => ({
	anime_id: '',
	title: { romaji: 'Unknown Title', english: '', native: '', user_preferred: 'Unknown Title' },
	cover_image: { color: '', large: '', extra_large: '', medium: '' },
	banner_image: '',
	description: '',
	genres: [],
	tags: [],
	studios: [],
	average_score: 0,
	format: '',
	status: '',
	season_year: '',
	episodes: 0,
	duration: 0,
	subbed: 0,
	dubbed: 0,
	start_date: null,
	next_airing: null
});

export const load: PageLoad = async ({ params, fetch, url }) => {
	const ep = url.searchParams.get('ep');
	const query = ep ? `?ep=${encodeURIComponent(ep)}` : '';
	let data: any = { anime: null, episodes: [], servers: [], subtitles: [] };
	try {
		const res = await fetch(`/api/v1/watch/${params.id}${query}`);
		if (res.ok) data = await res.json();
	} catch {
		// A transient failure here used to 500 the whole watch page; the empty
		// shell below renders instead and the player can retry from there.
	}
	return {
		...data,
		anime: data.anime ?? unknownAnime(),
		// Without an explicit episode the server resolves where the viewer left off.
		ep: String(data.episode?.number ?? ep ?? '1'),
		lang: url.searchParams.get('lang') ?? 'sub',
		// Only an explicit choice outranks the "Default to Dubbed" preference.
		langExplicit: url.searchParams.has('lang'),
		server: url.searchParams.get('server') ?? 'HD-2',
		// A link that names no server leaves the last pick in charge.
		serverExplicit: url.searchParams.has('server'),
		// Resolved here rather than from `location`, so the canonical is in the HTML a
		// crawler receives instead of only appearing after hydration.
		canonical: `${url.origin}/watch/${params.id}?ep=${Number(data.episode?.number ?? ep ?? 1)}`
	};
};
