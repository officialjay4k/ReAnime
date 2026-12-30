import { db, save } from '$lib/server/db';

/** Remove every row owned by, authored by, sent by, or addressed to a member. */
export function purgeAccount(userId: string): void {
	const store = db() as any;
	const drop = <T extends Record<string, any>>(rows: T[] | undefined, keys: string[]): T[] =>
		(rows ?? []).filter((row) => !keys.some((key) => row?.[key] === userId));

	store.users = (store.users ?? []).filter((row: any) => row.id !== userId);
	store.sessions = drop(store.sessions, ['user_id']);
	store.progress = drop(store.progress, ['user_id']);
	store.watchlist = drop(store.watchlist, ['user_id']);
	store.comments = drop(store.comments, ['user_id']);
	store.posts = drop(store.posts, ['user_id', 'author_id']);
	store.notifications = drop(store.notifications, ['user_id', 'actor_id']);
	store.chat = drop(store.chat, ['user_id', 'author_id']);
	store.friendships = drop(store.friendships, ['from_id', 'to_id']);
	store.follows = drop(store.follows, ['follower_id', 'following_id']);
	store.favorites = drop(store.favorites, ['user_id']);
	store.votes = drop(store.votes, ['user_id']);
	store.messages = drop(store.messages, ['from_id', 'to_id', 'sender_id', 'recipient_id']);
	store.room_members = drop(store.room_members, ['user_id']);
	store.room_chat = drop(store.room_chat, ['user_id', 'author_id']);
	store.tickets = drop(store.tickets, ['user_id', 'author_id']);
	store.requests = drop(store.requests, ['user_id', 'author_id']);
	store.shop_claims = drop(store.shop_claims, ['user_id']);
	store.level_events = drop(store.level_events, ['user_id']);
	store.lists = drop(store.lists, ['user_id']);
	store.xp_awards = drop(store.xp_awards, ['user_id']);
	store.aura_awards = drop(store.aura_awards, ['user_id']);
	store.watch_sessions = drop(store.watch_sessions, ['user_id']);
	store.invites = (store.invites ?? [])
		.filter((row: any) => row.user_id !== userId)
		.map((row: any) => ({
			...row,
			uses: (row.uses ?? []).filter((use: any) => use.user_id !== userId)
		}));
	save();
}
