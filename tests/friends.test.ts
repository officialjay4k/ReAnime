import { describe, expect, it } from 'vitest';

import { askKind, canAccept, pairOf } from '../src/lib/server/friends';
import type { Friendship } from '../src/lib/server/db';

const row = (over: Partial<Friendship> = {}): Friendship => ({
	id: 'f1',
	from_id: 'anna',
	to_id: 'ben',
	status: 'pending',
	created_at: '2026-01-01T00:00:00.000Z',
	...over
});

describe('pairOf', () => {
	it('finds the row from either side', () => {
		const rows = [row()];
		expect(pairOf(rows, 'anna', 'ben')?.id).toBe('f1');
		expect(pairOf(rows, 'ben', 'anna')?.id).toBe('f1');
	});

	it('ignores rows about other members', () => {
		expect(pairOf([row()], 'anna', 'cleo')).toBeUndefined();
		expect(pairOf([], 'anna', 'ben')).toBeUndefined();
	});
});

describe('askKind', () => {
	it('refuses a self ask', () => {
		expect(askKind(undefined, 'anna', 'anna')).toBe('self');
	});

	it('writes a pending row when nobody asked yet', () => {
		expect(askKind(undefined, 'anna', 'ben')).toBe('pending');
	});

	it('treats the other side asking first as a yes', () => {
		expect(askKind(row(), 'ben', 'anna')).toBe('accept');
	});

	it('leaves my own unanswered ask pending', () => {
		expect(askKind(row(), 'anna', 'ben')).toBe('pending');
	});

	it('knows an existing friendship', () => {
		expect(askKind(row({ status: 'accepted' }), 'anna', 'ben')).toBe('friend');
	});
});

describe('canAccept', () => {
	it('lets the asked member accept a pending row', () => {
		expect(canAccept(row(), 'ben')).toBe(true);
	});

	it('refuses the member who asked', () => {
		expect(canAccept(row(), 'anna')).toBe(false);
	});

	it('refuses an already accepted row', () => {
		expect(canAccept(row({ status: 'accepted' }), 'ben')).toBe(false);
	});

	it('refuses a stranger', () => {
		expect(canAccept(row(), 'cleo')).toBe(false);
		expect(canAccept(undefined, 'ben')).toBe(false);
	});
});
