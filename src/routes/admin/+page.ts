import { redirect } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [res, site, shopRes] = await Promise.all([
		fetch('/api/v1/admin/quests').catch(() => null),
		fetch('/api/v1/admin/site').catch(() => null),
		fetch('/api/v1/admin/shop').catch(() => null)
	]);
	if (res?.status === 401 || res?.status === 403) throw redirect(303, '/');
	const quests = res && res.ok ? await res.json() : { quests: [] };
	const settings = site && site.ok ? await site.json() : { site: null };
	const stock = shopRes && shopRes.ok ? await shopRes.json() : { items: [] };
	return {
		quests: quests.quests ?? [],
		notice: settings?.site?.notice ?? null,
		shop: stock.items ?? []
	};
};
