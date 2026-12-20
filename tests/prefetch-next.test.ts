import { describe, expect, it } from 'vitest';
import { PREFETCH_AT, shouldPrefetchNext } from '../src/lib/player-v1/progress';

const DURATION = 1440;

describe('shouldPrefetchNext', () => {
	it('waits for the halfway mark', () => {
		expect(shouldPrefetchNext(DURATION * (PREFETCH_AT - 0.01), DURATION, true, false)).toBe(false);
		expect(shouldPrefetchNext(DURATION * PREFETCH_AT, DURATION, true, false)).toBe(true);
		expect(shouldPrefetchNext(DURATION * 0.9, DURATION, true, false)).toBe(true);
	});

	it('does not warm an episode that does not exist', () => {
		expect(shouldPrefetchNext(DURATION, DURATION, false, false)).toBe(false);
	});

	it('asks once per episode', () => {
		expect(shouldPrefetchNext(DURATION, DURATION, true, true)).toBe(false);
	});

	it('respects a metered connection', () => {
		expect(shouldPrefetchNext(DURATION, DURATION, true, false, true)).toBe(false);
	});

	it('ignores a duration the player has not reported yet', () => {
		expect(shouldPrefetchNext(30, 0, true, false)).toBe(false);
	});

	it('ignores a position of zero', () => {
		expect(shouldPrefetchNext(0, DURATION, true, false)).toBe(false);
	});
});
