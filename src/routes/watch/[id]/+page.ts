import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch, url, data: serverData }) => {
	// Upstream's watch route only accepts the ids its catalog serves.
	const canonical = serverData?.canonical;
	if (canonical && canonical !== params.id)
		throw redirect(308, `/watch/${canonical}${url.search}`);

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
