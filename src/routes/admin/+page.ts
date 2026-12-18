import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/admin/quests').catch(() => null);
	if (res?.status === 401 || res?.status === 403) throw redirect(303, '/');
	const quests = res && res.ok ? await res.json() : { quests: [] };
	return { quests: quests.quests ?? [] };
};
