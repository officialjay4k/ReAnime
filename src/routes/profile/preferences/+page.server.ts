import type { PageServerLoad } from './$types';
import { currentUser } from '$lib/server/store';
import { projectSettings, selfUser } from '$lib/server/db';

/**
 * Guests may open preferences: upstream lets a signed-out visitor change the
 * playback and display options, which are stored per device, while the account,
 * sync and security panes stay behind sign-in. Those panes are gated in
 * SettingsShell, so the page itself does not redirect.
 *
 * The payload is the same shape `/api/v1/user` and `/api/v1/user/settings`
 * return, read straight from the store instead of through two subrequests.
 */
export const load: PageServerLoad = ({ cookies }) => {
	const session = currentUser(cookies);
	if (!session) return { user: null, settings: null };
	return {
		user: { success: true, user: selfUser(session.user) },
		settings: projectSettings(session.user.settings)
	};
};
