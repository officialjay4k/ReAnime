import type { PageServerLoad } from './$types';
import { db, levelFromXp, tierFor, publicUser } from '$lib/server/db';

/**
 * CloudHub v1 leaderboards, computed from the migrated document.
 *
 * Two boards, ordered exactly as v1's `community_leaderboard()`:
 *   completed — watchlist rows with status Completed, desc, then username asc
 *   shards    — the v1 shard score, desc, then completed, then username
 * Shards come from v1's own `shards_breakdown()` (stored on each user at
 * migration), so the order matches v1 without recomputing the watch ledger.
 */
export const load: PageServerLoad = () => {
        const store = db();
        const completed = new Map<string, number>();
        for (const row of store.watchlist) {
                if (row.status === 'Completed') completed.set(row.user_id, (completed.get(row.user_id) ?? 0) + 1);
        }

        const rows = store.users
                .filter((u) => !u.banned && !u.isPrivate)
                .map((u) => {
                        const { level } = levelFromXp(u.xp);
                        return {
                                id: u.id,
                                username: u.username,
                                displayName: u.display_name || u.username,
                                pfp: u.pfp,
                                nameplate: (u.nameplate ?? '').replace(/^plate_/, ''),
                                profileEffect: (u.profileEffect ?? '').replace(/^fx_/, ''),
                                level,
                                tier: tierFor(level).label,
                                completed: completed.get(u.id) ?? 0,
                                shards: u.shards?.total ?? 0,
                                shardsBreakdown: u.shards ?? null,
                                publicUser: publicUser(u)
                        };
                });

        const mostCompleted = [...rows]
                .sort((a, b) => b.completed - a.completed || a.username.localeCompare(b.username))
                .map((u, i) => ({ rank: i + 1, ...u }));
        const mostShards = [...rows]
                .sort(
                        (a, b) =>
                                b.shards - a.shards ||
                                b.completed - a.completed ||
                                a.username.localeCompare(b.username)
                )
                .map((u, i) => ({ rank: i + 1, ...u }));

        return { mostCompleted, mostShards };
};
