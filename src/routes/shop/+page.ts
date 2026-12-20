import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent }) => {
	// The catalogue is public; the wallet comes with the layout's account.
	const { user } = await parent();
	const shop = await fetch('/api/v1/shop').catch(() => null);
	const payload =
		shop && shop.ok ? await shop.json() : { categories: [], seasons: [], nextChange: null };
	return { shop: payload, user: user ?? null };
};
