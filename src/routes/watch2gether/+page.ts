import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/watch2gether/rooms?tab=all&page=1').catch(() => null);
	const data = res && res.ok ? await res.json() : { rooms: [], counts: {}, pages: 1 };
	return { feed: data };
};
