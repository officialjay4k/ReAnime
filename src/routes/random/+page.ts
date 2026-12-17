import { error, redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, url }) => {
	const res = await fetch('/api/v1/anime/list?kind=trending&limit=40').catch(() => null);
	const list: any[] = res && res.ok ? ((await res.json()).data ?? []) : [];
	if (!list.length) throw redirect(302, '/search');

	const pick = list[Math.floor(Math.random() * list.length)];
	if (url.searchParams.has('debug')) throw redirect(302, `/anime/${pick.anime_id}`);

	const detail = await fetch(`/api/v1/anime/${pick.anime_id}`);
	if (!detail.ok) throw error(detail.status, 'Could not load that anime');
	const rating = await fetch(`/api/v1/anime/${pick.anime_id}/rating`).then((r) =>
		r.ok ? r.json() : null
	);
	return { ...(await detail.json()), rating };
};
