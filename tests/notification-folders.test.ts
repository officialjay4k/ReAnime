import { describe, expect, it } from 'vitest';
import { folderOf, hasUnread, openingFolder, rowsIn, type Row } from '../src/lib/notifications';

const row = (id: string, folder: string | undefined, read: boolean): Row => ({
	id,
	folder,
	read,
	created_at: '2026-12-23T09:00:00.000Z'
});

const ORDER = ['community', 'anime', 'system'] as const;

describe('notification folders', () => {
	it('files a friend request under system', () => {
		expect(folderOf(row('a', 'friends', false))).toBe('system');
		expect(folderOf(row('b', 'community', true))).toBe('community');
		expect(folderOf(row('c', undefined, true))).toBe('community');
	});

	it('counts unread per folder, not across the inbox', () => {
		const rows = [row('a', 'community', true), row('b', 'system', false)];
		expect(rowsIn(rows, 'community')).toHaveLength(1);
		expect(hasUnread(rows, 'community')).toBe(false);
		expect(hasUnread(rows, 'system')).toBe(true);
	});

	it('opens on the current folder when it has something unread', () => {
		const rows = [row('a', 'community', false), row('b', 'system', false)];
		expect(openingFolder(rows, 'system', ORDER)).toBe('system');
	});

	it('moves to the folder that does have unread notices', () => {
		const rows = [row('a', 'community', true), row('b', 'system', false), row('c', 'system', false)];
		expect(openingFolder(rows, 'community', ORDER)).toBe('system');
	});

	it('falls back to a folder with rows when nothing is unread', () => {
		const rows = [row('a', 'anime', true)];
		expect(openingFolder(rows, 'community', ORDER)).toBe('anime');
	});

	it('keeps the default when the inbox is empty', () => {
		expect(openingFolder([], 'community', ORDER)).toBe('community');
	});

	it('prefers community among equally unread folders', () => {
		const rows = [row('a', 'anime', false), row('b', 'community', false)];
		expect(openingFolder(rows, 'system', ORDER)).toBe('community');
	});
});
