/**
 * Concurrent viewers per title and episode.
 *
 * A viewer counts while their page keeps sending heartbeats; two missed beats
 * drop them, so closed tabs and paused players fall out on their own. Counts
 * live in this process only — the app runs as one Node server, and a shared
 * counter would let a replayed request inflate the number.
 */

const TTL_MS = 70_000;
const VIEWER_RE = /^[A-Za-z0-9_-]{8,64}$/;

type Viewers = Map<string, number>;
const seen = new Map<string, Viewers>();

const keyFor = (animeId: string, episode: number) => `${animeId}|${episode}`;

function prune(now: number): void {
	for (const [key, viewers] of seen) {
		for (const [viewer, at] of viewers) if (now - at > TTL_MS) viewers.delete(viewer);
		if (!viewers.size) seen.delete(key);
	}
}

export const isViewerId = (value: unknown): value is string =>
	typeof value === 'string' && VIEWER_RE.test(value);

/** Records a heartbeat and returns how many viewers the episode now has. */
export function touch(animeId: string, episode: number, viewer: string): number {
	const now = Date.now();
	prune(now);
	const key = keyFor(animeId, episode);
	let viewers = seen.get(key);
	if (!viewers) seen.set(key, (viewers = new Map()));
	viewers.set(viewer, now);
	return viewers.size;
}

export function leave(animeId: string, episode: number, viewer: string): void {
	const key = keyFor(animeId, episode);
	const viewers = seen.get(key);
	if (!viewers) return;
	viewers.delete(viewer);
	if (!viewers.size) seen.delete(key);
}

export function watchingEpisode(animeId: string, episode: number): number {
	prune(Date.now());
	return seen.get(keyFor(animeId, episode))?.size ?? 0;
}

/** Everyone in the title, any episode. */
export function watchingTitle(animeId: string): number {
	prune(Date.now());
	const viewers = new Set<string>();
	for (const [key, list] of seen) {
		if (!key.startsWith(`${animeId}|`)) continue;
		for (const viewer of list.keys()) viewers.add(viewer);
	}
	return viewers.size;
}
