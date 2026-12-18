import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch, parent }) => {
	const { user } = await parent();
	if (!user) throw error(404, 'Not found');
	const [quests, daily] = await Promise.all([
		fetch('/api/v1/quests').catch(() => null),
		fetch('/api/v1/card/claim').catch(() => null)
	]);
	return {
		quests: quests && quests.ok ? await quests.json() : { quests: [] },
		daily: daily && daily.ok ? await daily.json() : null
	};
};
