import type { PageLoad } from './$types';

export const load: PageLoad = async ({ fetch }) => {
	const [requests, guidelines] = await Promise.all([
		fetch('/api/v1/requests/list').catch(() => null),
		fetch('/api/v1/guidelines').catch(() => null)
	]);
	return {
		requests: requests && requests.ok ? await requests.json() : { requests: [] },
		guidelines: guidelines && guidelines.ok ? await guidelines.json() : null
	};
};
