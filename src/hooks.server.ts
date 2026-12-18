import type { Handle, HandleServerError } from '@sveltejs/kit';
import { redirect } from '@sveltejs/kit';
import { initStore, refreshStore, flush } from '$lib/server/db';
import { initSentry, captureError } from '$lib/server/sentry';
import { feedArticles } from '$lib/server/news-feed';
import { currentUser, episodesFor, search } from '$lib/server/store';
import { searchCatalog } from '$lib/server/search-catalog';
import { detailFor, detailIds } from '$lib/server/anime-detail';

let warmed = false;

/**
 * Load the store once per process, pull any newer revision another instance
 * committed, and make sure our own writes are durable before the response
 * leaves, so a serverless instance can be recycled at any point.
 */
export const handle: Handle = async ({ event, resolve }) => {
	initSentry();
	await initStore();
	await refreshStore();
	if (!warmed) {
		warmed = true;
		// The newsroom feeds take seconds to answer; warm them off the request path.
		void feedArticles();
		// The catalogue indexes build lazily and a cold build costs seconds, which the
		// first visitor would otherwise pay on /watch or /anime.
		const first = searchCatalog().anime[0];
		if (first) {
			search('a');
			episodesFor(first);
			const [id] = detailIds();
			if (id) void detailFor(id);
		}
	}
	// Upstream lets a guest open preferences: playback and display options are per
	// device. The account, sync and security panes, and the profile itself, stay
	// member-only.
	const guestPrefs = event.url.pathname === '/profile/preferences';
	if (event.url.pathname.startsWith('/profile') && !guestPrefs && !currentUser(event.cookies)) {
		throw redirect(307, `/?auth=login&next=${encodeURIComponent(event.url.pathname)}`);
	}

	// The site marks the interface locale in a cookie; match the name it uses.
	if (!event.cookies.get('APP_LOCALE')) {
		event.cookies.set('APP_LOCALE', 'en', {
			path: '/',
			maxAge: 60 * 60 * 24 * 365,
			sameSite: 'lax',
			httpOnly: false
		});
	}
	const response = await resolve(event);
	await flush();
	return response;
};

export const handleError: HandleServerError = ({ error, event, status, message }) => {
	if (status !== 404) {
		captureError(error, { path: event.url.pathname, status });
	}
	return { message };
};
