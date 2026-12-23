import { describe, expect, it } from 'vitest';
import { pruneDoc, type DB } from '../src/lib/server/db';

const base = () =>
	({
		users: [{ id: 'u1' }],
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
		news_views: []
	}) as unknown as DB;

const session = (token: string, daysAgo: number) => ({
	token,
	user_id: 'u1',
	created_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString()
});

describe('pruneDoc', () => {
	it('drops sessions older than the window and keeps the newest per user', () => {
		const doc = base();
		doc.sessions = [
			session('ancient', 200),
			...Array.from({ length: 12 }, (_, i) => session(`s${i}`, i))
		];
		pruneDoc(doc);
		expect(doc.sessions.map((s) => s.token)).not.toContain('ancient');
		expect(doc.sessions).toHaveLength(8);
		expect(doc.sessions[0].token).toBe('s0');
	});

	it('keeps a short session list untouched', () => {
		const doc = base();
		doc.sessions = [session('a', 1), session('b', 2)];
		pruneDoc(doc);
		expect(doc.sessions).toHaveLength(2);
	});

	it('caps the award log per user but leaves user content alone', () => {
		const doc = base();
		doc.xp_awards = Array.from({ length: 1200 }, (_, i) => ({
			id: `x${i}`,
			user_id: 'u1'
		})) as never;
		doc.comments = Array.from({ length: 1200 }, (_, i) => ({ id: `c${i}` })) as never;
		pruneDoc(doc);
		expect(doc.xp_awards).toHaveLength(1200);
		expect(doc.comments).toHaveLength(1200);
	});

	it('leaves a small award log as it is', () => {
		const doc = base();
		doc.xp_awards = [{ id: 'x1', user_id: 'u1' }] as never;
		pruneDoc(doc);
		expect(doc.xp_awards).toHaveLength(1);
	});
});

describe('pruneDoc: notifications', () => {
const note = (id: string, read: boolean, daysAgo: number) => ({
id,
user_id: 'u1',
folder: 'community' as const,
title: 't',
body: 'b',
href: '/',
created_at: new Date(Date.now() - daysAgo * 86_400_000).toISOString(),
read
});

it('drops a read notification after a month but keeps an unread one', () => {
const doc = base();
doc.notifications = [note('old-read', true, 40), note('old-unread', false, 40)] as never;

const kept = pruneDoc(doc).notifications.map((n) => n.id);
expect(kept).toContain('old-unread');
expect(kept).not.toContain('old-read');
});

it('keeps a read notification from last week', () => {
const doc = base();
doc.notifications = [note('recent-read', true, 7)] as never;
expect(pruneDoc(doc).notifications.map((n) => n.id)).toEqual(['recent-read']);
});
});
