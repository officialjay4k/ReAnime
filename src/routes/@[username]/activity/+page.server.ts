import { error } from '@sveltejs/kit';
import { db, levelFromXp, tierFor } from '$lib/server/db';
import { activityFor } from '$lib/server/activity';
import { currentUser } from '$lib/server/store';
import type { PageServerLoad } from './$types';

/**
 * The page is counted, not fetched: the same rows the profile shows are summed
 * here so the first paint carries every figure and the browser makes no second
 * call for them. The public `/api/v1/public/<name>/activity` endpoint serves the
 * paginated feed for clients that only want the trace.
 */
export const load: PageServerLoad = ({ params, cookies }) => {
        const name = params.username.replace(/^@/, '');
        const owner = db().users.find((u) => u.username.toLowerCase() === name.toLowerCase());
        if (!owner) error(404, 'User not found');

        const viewer = currentUser(cookies);
        if (owner.isPrivate && viewer?.user.id !== owner.id) {
                error(403, 'This profile is private');
        }

        const activity = activityFor(owner, { limit: 5 });
        return {
                activity,
                user: {
                        username: owner.username,
                        displayName: owner.display_name || owner.username,
                        pfp: owner.pfp,
                        avatarFrame: owner.avatarFrame,
                        banner: owner.banner,
                        tier: tierFor(levelFromXp(owner.xp).level).id
                },
                isOwner: viewer?.user.id === owner.id
        };
};
