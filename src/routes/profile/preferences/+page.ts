import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [user, settings] = await Promise.all([
		fetch('/api/v1/user').catch(() => null),
		fetch('/api/v1/user/settings').catch(() => null)
	]);
	return {
		user: user && user.ok ? await user.json() : null,
		settings: settings && settings.ok ? await settings.json() : null
	};
};
