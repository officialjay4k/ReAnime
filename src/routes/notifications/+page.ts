import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const res = await fetch('/api/v1/notifications').catch(() => null);
	const data = res && res.ok ? await res.json() : { notifications: [] };
	return { notifications: data.notifications ?? [], unread: data.unread ?? 0 };
};
