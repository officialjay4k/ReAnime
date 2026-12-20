import { describe, expect, it } from 'vitest';
import { mergeDocs, remoteWins, type DB } from '../src/lib/server/db';

const doc = (over: Partial<DB> = {}) =>
	({
		users: [],
		sessions: [],
		progress: [],
		watchlist: [],
		comments: [],
		posts: [],
		notifications: [],
		chat: [],
		friendships: [],
		votes: [],
		messages: [],
		rooms: [],
		tickets: [],
		requests: [],
		shop_claims: [],
		level_events: [],
		lists: [],
		invites: [],
		shop: [],
		quests: [],
		media: [],
		news_views: [],
		...over
	}) as unknown as DB;

describe('mergeDocs', () => {
	it('keeps a session this isolate created but never committed', () => {
		// The 401: a sign-in made here vanished when another isolate committed,
		// because sessions have no `id` for the old merge to match on.
		const remote = doc({
			users: [{ id: 'u1', username: 'kaz' } as never],
			sessions: [{ token: 'old', user_id: 'u1', created_at: '2026-01-01T00:00:00Z' }]
		});
		const local = doc({
			users: [{ id: 'u1', username: 'kaz' } as never],
			sessions: [
				{ token: 'old', user_id: 'u1', created_at: '2026-01-01T00:00:00Z' },
				{ token: 'fresh', user_id: 'u1', created_at: '2026-01-02T00:00:00Z' }
			]
		});
		const merged = mergeDocs(remote, local);
		expect(merged.sessions.map((s) => s.token).sort()).toEqual(['fresh', 'old']);
	});

	it('keeps a watchlist entry keyed by user and anime', () => {
		const remote = doc();
		const local = doc({
			watchlist: [
				{ user_id: 'u1', anime_id: 'naruto', status: 'Watching', score: 0, progress: 3 } as never
			]
		});
		const merged = mergeDocs(remote, local);
		expect(merged.watchlist).toHaveLength(1);
		expect(merged.watchlist[0].anime_id).toBe('naruto');
	});

	it('keeps votes, which the collection list used to omit', () => {
		const remote = doc();
		const local = doc({
			votes: [
				{ user_id: 'u1', target_type: 'comment', target_id: 'c1', direction: 1, at: 'now' } as never
			]
		});
		const merged = mergeDocs(remote, local);
		expect(merged.votes).toHaveLength(1);
	});

	it('lets the committed row win for the same identity', () => {
		const remote = doc({
			watchlist: [
				{ user_id: 'u1', anime_id: 'naruto', status: 'Completed', score: 9, progress: 24 } as never
			]
		});
		const local = doc({
			watchlist: [
				{ user_id: 'u1', anime_id: 'naruto', status: 'Watching', score: 0, progress: 3 } as never
			]
		});
		const merged = mergeDocs(remote, local);
		expect(merged.watchlist).toHaveLength(1);
		expect(merged.watchlist[0].status).toBe('Completed');
	});

	it('does not duplicate a claim made twice for the same day', () => {
		const claim = { user_id: 'u1', item_id: 'frame', at: '2026-02-03T10:00:00Z' };
		const merged = mergeDocs(
			doc({ shop_claims: [claim] }),
			doc({ shop_claims: [{ ...claim, at: '2026-02-03T22:00:00Z' }] })
		);
		expect(merged.shop_claims).toHaveLength(1);
	});

	it('keeps local-only collections the remote document never heard of', () => {
		const remote = doc();
		const local = doc({ xp_awards: [{ id: 'a1' } as never] });
		expect(mergeDocs(remote, local).xp_awards).toHaveLength(1);
	});
});

describe('remoteWins', () => {
	it('reports a purge so the stale copy is not merged back', () => {
		// A purge removes rows, and a deletion is invisible to the additive merge: the
		// row is simply absent from the remote copy. Without a generation token every
		// warm isolate would write the removed accounts back on its next commit.
		const stale = doc({ users: [{ id: 'u1' }, { id: 'u2' }] as never });
		(stale as unknown as Record<string, unknown>).reset_token = 'aaa';
		const purged = doc({ users: [{ id: 'u1' }] as never });
		(purged as unknown as Record<string, unknown>).reset_token = 'bbb';
		expect(remoteWins(stale, purged)).toBe(true);
	});

	it('lets an ordinary version bump merge as before', () => {
		const local = doc();
		const remote = doc();
		(local as unknown as Record<string, unknown>).reset_token = 'same';
		(remote as unknown as Record<string, unknown>).reset_token = 'same';
		expect(remoteWins(local, remote)).toBe(false);
	});

	it('treats a missing token as its own generation', () => {
		expect(remoteWins(doc(), doc())).toBe(false);
		expect(remoteWins(null, doc())).toBe(false);
	});
});
