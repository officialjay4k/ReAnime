import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [shop, user] = await Promise.all([
		fetch('/api/v1/shop').catch(() => null),
		fetch('/api/v1/user').catch(() => null)
	]);
	const payload =
		shop && shop.ok ? await shop.json() : { categories: [], seasons: [], nextChange: null };
	const me = user && user.ok ? await user.json() : null;
	return { shop: payload, user: me?.user ?? null };
};
