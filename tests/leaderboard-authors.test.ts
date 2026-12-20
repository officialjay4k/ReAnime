import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { db, save } from '../src/lib/server/db';
import { call } from './helpers/api';

/**
 * A comment imported from the upstream thread has no local account: its author
 * travels inline in `author_snapshot`. The leaderboard used to look the author up
 * in the local user table only and print `deleted` for every imported row, which
 * is what the live board showed under `#1 DELETED`. The fixture writes the store
 * directly because no endpoint creates a row without an account — that is the
 * whole point of the snapshot.
 */

const importComment = (overrides: Partial<ReturnType<typeof db>['comments'][number]>) => {
	const store = db();
	store.comments.push({
		id: 'imported-comment-1',
		user_id: 'upstream:4821',
		target_type: 'anime',
		target_id: 'probe-title',
		body: 'this has unnecessarily good animation',
		likes: 34,
		dislikes: 0,
		created_at: new Date().toISOString(),
		pinned: false,
		hidden: false,
		spoiler: false,
		author_snapshot: {
			username: 'YuriDopted',
			avatar: 'https://static.anicdn.cc/uploads/YuriDopted.png',
			level: 12,
			role: 'User'
		},
		source_id: '4821',
		...overrides
	});
	save();
};

describe('leaderboard comment authors', () => {
	it('names the author of an imported comment instead of deleted', async () => {
		importComment({});

		const res = await call(null, '/leaderboard');
		expect(res.status).toBe(200);

		const rows = res.body.top_comments as { author: string; avatar: string }[];
		const row = rows.find((entry) => entry.author === 'YuriDopted');
		expect(row, JSON.stringify(rows)).toBeTruthy();
		expect(row?.avatar).toBe('https://static.anicdn.cc/uploads/YuriDopted.png');
		expect(rows.map((entry) => entry.author)).not.toContain('deleted');
	});

	it('falls back to the mascot when the snapshot has no picture', async () => {
		importComment({
			id: 'imported-comment-2',
			likes: 99,
			author_snapshot: { username: 'hzfa', avatar: '', level: 3, role: 'User' }
		});

		const res = await call(null, '/leaderboard');
		const rows = res.body.top_comments as { author: string; avatar: string }[];
		const row = rows.find((entry) => entry.author === 'hzfa');
		expect(row?.avatar).toBe('/rover.jpg');
	});
});
