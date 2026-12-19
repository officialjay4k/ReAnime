import type { LayoutServerLoad } from './$types';
import { currentUser, rankFor, titleFor } from '$lib/server/store';
import { selfUser, levelFromXp, projectSettings } from '$lib/server/db';

/**
 * Resolves the signed-in user for the shell. The original exposes the same
 * information through `GET /api/v1/user`; doing it in the layout loader keeps
 * the first paint already signed-in, which is what the site does too.
 */
export const load: LayoutServerLoad = ({ cookies }) => {
	const session = currentUser(cookies);
	if (!session) {
		return { user: null, settings: null, progress: null, rank: null, title: null };
	}
	const { into, need } = levelFromXp(session.user.xp);
	return {
		user: selfUser(session.user),
		settings: projectSettings(session.user.settings),
		progress: { into, need },
		rank: rankFor(session.user.level),
		title: titleFor(session.user.level)
	};
};
