import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/watch2gether/rooms').catch(() => null);
	const data = res && res.ok ? await res.json() : { rooms: [] };
	return { rooms: data.rooms ?? [] };
};
