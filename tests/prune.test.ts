import './isolate-data-dir';
import { describe, it, expect } from 'vitest';
import { pruneDoc, type DB } from '../src/lib/server/db';

const day = 86_400_000;

function doc(): DB {
	return {
		sessions: [
			{ token: 'fresh', user_id: 'u1', created_at: new Date(Date.now() - day).toISOString() },
			{ token: 'stale', user_id: 'u1', created_at: new Date(Date.now() - 45 * day).toISOString() }
		],
		notifications: Array.from({ length: 260 }, (_, i) => ({
			id: String(i),
			user_id: 'u1',
			folder: 'system' as const,
			title: `t${i}`,
			body: '',
			href: '/',
			created_at: new Date(Date.now() - i * 60_000).toISOString(),
			read: false
		})),
		level_events: Array.from({ length: 700 }, (_, i) => ({
			user_id: 'u1',
			level: i,
			title: '',
			at: ''
		})),
		chat: Array.from({ length: 45 }, (_, i) => ({ id: String(i) }))
	} as unknown as DB;
}

describe('document pruning', () => {
	it('drops sessions older than the cookie lifetime', () => {
		const d = doc();
		pruneDoc(d);
		expect(d.sessions.map((s) => s.token)).toEqual(['fresh']);
	});

	it('keeps the newest notifications for each reader', () => {
		const d = doc();
		pruneDoc(d);
		expect(d.notifications).toHaveLength(200);
		expect(d.notifications[0].title).toBe('t0');
		expect(d.notifications.at(-1)?.title).toBe('t199');
	});

	it('caps level history and the chat window', () => {
		const d = doc();
		pruneDoc(d);
		// The cap is per user, not global: one account keeps its last 40 level-ups.
		expect(d.level_events).toHaveLength(40);
		expect(d.level_events.at(-1)?.level).toBe(699);
		expect(d.chat).toHaveLength(30);
	});

	it('leaves a small document untouched', () => {
		const d = doc();
		d.sessions = d.sessions.slice(0, 1);
		d.notifications = d.notifications.slice(0, 3);
		d.level_events = [];
		d.chat = [];
		pruneDoc(d);
		expect(d.notifications).toHaveLength(3);
	});
});
