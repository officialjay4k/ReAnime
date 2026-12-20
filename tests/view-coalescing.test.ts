import { describe, expect, it } from 'vitest';
import { VIEW_FLUSH_MS, bumpViews, flushViews, viewWrites } from '$lib/server/news-feed';

/**
 * A view arrives with every read. Writing it through on each read is how a single
 * popular article turns into thousands of document writes, so the count is
 * updated in memory immediately and persisted on a minute window.
 *
 * The flush clock is module state, so these tests share one monotonic timeline
 * and assert deltas: a wall-clock test of a 60-second window is a flake, and a
 * fresh-clock assumption per test is a lie about the module.
 */

let clock = Date.now() + 1_000_000;
const tick = (ms: number) => (clock += ms);

describe('view counts are coalesced', () => {
	it('counts every view immediately, whoever asks', () => {
		const first = bumpViews('coalesce-a', clock);
		tick(1);
		const second = bumpViews('coalesce-a', clock);
		expect(second).toBe(first + 1);
	});

	it('writes the document at most once per window, however many reads', () => {
		const before = viewWrites();
		for (let i = 0; i < 50; i++) {
			tick(1);
			bumpViews('coalesce-b', clock);
		}
		expect(viewWrites() - before).toBeLessThanOrEqual(1);
	});

	it('writes once the window has passed', () => {
		const before = viewWrites();
		tick(VIEW_FLUSH_MS + 1);
		bumpViews('coalesce-c', clock);
		expect(viewWrites()).toBe(before + 1);
	});

	it('flushes a pending count when a later read closes the window', () => {
		tick(1);
		bumpViews('coalesce-d', clock);
		const before = viewWrites();
		tick(VIEW_FLUSH_MS + 1);
		flushViews(clock);
		expect(viewWrites()).toBe(before + 1);
	});

	it('does nothing when there is nothing pending', () => {
		const before = viewWrites();
		tick(VIEW_FLUSH_MS * 10);
		flushViews(clock);
		expect(viewWrites()).toBe(before);
	});
});
