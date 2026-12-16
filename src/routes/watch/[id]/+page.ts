import type { PageLoad } from './$types';

export const load: PageLoad = async ({ params, fetch, url }) => {
	const res = await fetch(`/api/v1/watch/${params.id}`);
	const data = res.ok
		? await res.json()
		: { anime: null, episodes: [], servers: [], subtitles: [] };
	return {
		...data,
		ep: url.searchParams.get('ep') ?? '1',
		lang: url.searchParams.get('lang') ?? 'sub',
		server: url.searchParams.get('server') ?? 'HD-1'
	};
};
