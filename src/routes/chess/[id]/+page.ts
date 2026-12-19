import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, params }) => {
const res = await fetch(`/api/v1/chess/games/${params.id}`).catch(() => null);
if (!res || !res.ok) return { game: null };
return { game: await res.json() };
};
