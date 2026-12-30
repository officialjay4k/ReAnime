import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent }) => {
	const { user } = await parent();
	if (!user) return { notifications: [], unread: 0 };
	const res = await fetch('/api/v1/notifications').catch(() => null);
	const data = res && res.ok ? await res.json() : { notifications: [] };
	return { notifications: data.notifications ?? [], unread: data.unread ?? 0 };
};
