import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/shop').catch(() => null);
	const shop = res && res.ok ? await res.json() : { categories: [], owned: [] };
	const owned = new Set<string>((shop.owned ?? []).map((o: any) => o.id));
	const items = (shop.categories ?? [])
		.flatMap((c: any) => c.items ?? [])
		.filter((i: any) => owned.has(i.id));
	return { items };
};
