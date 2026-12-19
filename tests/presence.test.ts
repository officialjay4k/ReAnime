import { describe, expect, it, vi, afterEach } from 'vitest';

import { leave, touch, watchingEpisode, watchingTitle, isViewerId } from '$lib/server/presence';

afterEach(() => vi.useRealTimers());

describe('presence', () => {
	it('counts distinct viewers per episode and drops them on leave', () => {
		const id = 'title-a';
		expect(touch(id, 1, 'viewer_0001')).toBe(1);
		expect(touch(id, 1, 'viewer_0002')).toBe(2);
		expect(touch(id, 1, 'viewer_0001')).toBe(2);
		expect(watchingEpisode(id, 1)).toBe(2);
		leave(id, 1, 'viewer_0001');
		expect(watchingEpisode(id, 1)).toBe(1);
		leave(id, 1, 'viewer_0002');
		expect(watchingEpisode(id, 1)).toBe(0);
	});

	it('counts a viewer once per title across episodes', () => {
		const id = 'title-b';
		touch(id, 1, 'viewer_0003');
		touch(id, 2, 'viewer_0003');
		expect(watchingEpisode(id, 1)).toBe(1);
		expect(watchingEpisode(id, 2)).toBe(1);
		expect(watchingTitle(id)).toBe(1);
	});

	it('expires viewers that stop sending heartbeats', () => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
		const id = 'title-c';
		touch(id, 1, 'viewer_0004');
		expect(watchingTitle(id)).toBe(1);
		vi.setSystemTime(new Date('2026-01-01T00:02:00Z'));
		expect(watchingTitle(id)).toBe(0);
	});

	it('rejects tokens that are not plausible viewer ids', () => {
		expect(isViewerId('viewer_0005')).toBe(true);
		expect(isViewerId('short')).toBe(false);
		expect(isViewerId(undefined)).toBe(false);
		expect(isViewerId('bad token with spaces')).toBe(false);
	});
});
