import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch, url }) => {
	const ep = url.searchParams.get('ep');
	const query = ep ? `?ep=${encodeURIComponent(ep)}` : '';
	const res = await fetch(`/api/v1/watch/${params.id}${query}`);
	const data = res.ok
		? await res.json()
		: { anime: null, episodes: [], servers: [], subtitles: [] };
	return {
		...data,
		// Without an explicit episode the server resolves where the viewer left off.
		ep: String(data.episode?.number ?? ep ?? '1'),
		lang: url.searchParams.get('lang') ?? 'sub',
		server: url.searchParams.get('server') ?? 'HD-2'
	};
};
