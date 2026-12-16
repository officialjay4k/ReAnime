import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [shop, user, frames] = await Promise.all([
		fetch('/api/v1/shop').catch(() => null),
		fetch('/api/v1/user').catch(() => null),
		fetch('/api/v1/frames').catch(() => null)
	]);
	return {
		items: shop && shop.ok ? (await shop.json()).items ?? [] : [],
		user: user && user.ok ? await user.json() : null,
		frames: frames && frames.ok ? (await frames.json()).frames ?? [] : []
	};
};
