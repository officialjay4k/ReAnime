import type { LayoutServerLoad } from './$types';
import { currentUserFresh, rankFor, titleFor } from '$lib/server/store';
import { selfUser, levelFromXp, projectSettings } from '$lib/server/db';

/**
 * Resolves the signed-in user for the shell. The original exposes the same
 * information through `GET /api/v1/user`; doing it in the layout loader keeps
 * the first paint already signed-in, which is what the site does too.
 */
export const load: LayoutServerLoad = async ({ cookies, platform }) => {
	const env = platform?.env as { PLAYER_V1?: string } | undefined;
	// Default on: the flag exists to roll back, so a missing var keeps the port.
	const features = { playerV1: (env?.PLAYER_V1 ?? 'on').toLowerCase() !== 'off' };
	// The row, not the isolate's copy: a page served by an isolate that loaded its
	// document before the sign-in would otherwise paint signed-out and the player
	// would skip every progress write.
	const session = await currentUserFresh(cookies);
	if (!session) {
		return { user: null, settings: null, progress: null, rank: null, title: null, features };
	}
	const { into, need } = levelFromXp(session.user.xp);
	return {
		user: selfUser(session.user),
		settings: projectSettings(session.user.settings),
		progress: { into, need },
		rank: rankFor(session.user.level),
		title: titleFor(session.user.level),
		features
	};
};
