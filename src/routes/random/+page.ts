import type { PageLoad } from './$types';
import { redirect } from '@sveltejs/kit';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/anime/list?kind=trending&limit=40').catch(() => null);
	const list: any[] = res && res.ok ? (await res.json()).data ?? [] : [];
	if (!list.length) throw redirect(302, '/search');
	const pick = list[Math.floor(Math.random() * list.length)];
	throw redirect(302, `/anime/${pick.anime_id}`);
};
