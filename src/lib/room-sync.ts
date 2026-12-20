/**
 * Playback arithmetic shared by the room page and its tests.
 *
 * The server stores a position and the moment it was set. While the room is
 * playing, the position everyone should be at is that stored one plus the time
 * since — which is why `updated_at` travels with every payload instead of the
 * server ticking a counter nobody can watch.
 */

export interface Playback {
	position: number;
	playing: boolean;
	updated_at: string | null;
	updated_by?: string | null;
}

/** Beyond this many seconds out of step, a follower seeks instead of drifting. */
export const SYNC_TOLERANCE = 2;

export function positionAt(playback: Playback, now: number = Date.now()): number {
	const base = Math.max(0, Number(playback.position) || 0);
	if (!playback.playing || !playback.updated_at) return base;
	const at = Date.parse(playback.updated_at);
	if (!Number.isFinite(at)) return base;
	return base + Math.max(0, now - at) / 1000;
}

/** How far the local player is ahead of (positive) or behind (negative) the room. */
export function drift(local: number, playback: Playback, now: number = Date.now()): number {
	return local - positionAt(playback, now);
}

export function needsSeek(
	local: number,
	playback: Playback,
	now: number = Date.now(),
	tolerance: number = SYNC_TOLERANCE
): boolean {
	return Math.abs(drift(local, playback, now)) > tolerance;
}
