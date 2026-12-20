import { describe, expect, it } from 'vitest';
import { drift, needsSeek, positionAt, SYNC_TOLERANCE } from '../src/lib/room-sync';

const T0 = Date.parse('2026-12-20T12:00:00.000Z');
const paused = { position: 42, playing: false, updated_at: '2026-12-20T12:00:00.000Z' };
const playing = { position: 42, playing: true, updated_at: '2026-12-20T12:00:00.000Z' };

describe('positionAt', () => {
	it('holds the stored position while paused, however long ago it was set', () => {
		expect(positionAt(paused, T0 + 600_000)).toBe(42);
	});

	it('advances with wall time while playing', () => {
		expect(positionAt(playing, T0 + 8_000)).toBe(50);
		expect(positionAt(playing, T0 + 8_500)).toBe(50.5);
	});

	it('never runs backwards when the clock disagrees', () => {
		expect(positionAt(playing, T0 - 5_000)).toBe(42);
	});

	it('treats a missing or unparsable timestamp as a still frame', () => {
		expect(positionAt({ position: 7, playing: true, updated_at: null }, T0)).toBe(7);
		expect(positionAt({ position: 7, playing: true, updated_at: 'not a date' }, T0)).toBe(7);
	});

	it('survives a nonsense position', () => {
		expect(positionAt({ position: Number.NaN, playing: false, updated_at: null }, T0)).toBe(0);
		expect(positionAt({ position: -5, playing: false, updated_at: null }, T0)).toBe(0);
	});
});

describe('drift and needsSeek', () => {
	it('reports the local player ahead of the room as positive', () => {
		expect(drift(60, playing, T0 + 10_000)).toBe(8);
	});

	it('seeks only past the tolerance, in either direction', () => {
		// Ten seconds after a playing frame set at 42, the room is at 52.
		const at = T0 + 10_000;
		expect(needsSeek(52, playing, at)).toBe(false);
		expect(needsSeek(53.5, playing, at)).toBe(false);
		expect(needsSeek(54.5, playing, at)).toBe(true);
		expect(needsSeek(49.5, playing, at)).toBe(true);
	});

	it('uses the tolerance it is given', () => {
		expect(needsSeek(57.5, playing, T0 + 10_000, 5)).toBe(true);
		expect(needsSeek(57.5, playing, T0 + 10_000, 6)).toBe(false);
	});

	it('keeps a default tolerance small enough to be invisible', () => {
		expect(SYNC_TOLERANCE).toBeLessThanOrEqual(3);
	});
});
