import { browser } from '$app/environment';
import { cachedGet } from '$lib/localcache';
import type { PageLoad } from './$types';

const PATH = '/api/v1/schedule?slim=1';

export const load: PageLoad = async ({ fetch }) => {
	const body = async () => {
		const res = await fetch(PATH).catch(() => null);
		return res && res.ok ? await res.json() : { schedule: [] };
	};
	// The week grid is the same for everybody and changes once a day; browsers keep
	// it for five minutes, so flipping between days costs nothing.
	const data = browser ? await cachedGet('schedule', body, 5 * 60_000) : await body();
	return { schedule: data.schedule ?? [] };
};
