/**
 * v1's progress semantics, ported from `Watch.tsx` (`handleProgress`):
 *
 * - every tick is mirrored to localStorage, so a signed-out viewer keeps their
 *   place and a signed-in one keeps it on this device even if the write fails;
 * - the network write is throttled (5 s), because one request per tick would be
 *   a request every five seconds of playback per viewer;
 * - a flush (pause, seek, pagehide, visibility hidden) writes immediately,
 *   because the tab may be going away and the last few seconds are otherwise lost;
 * - a `0` that arrives before the resume seek lands is dropped, otherwise it
 *   would overwrite the position the viewer is resuming from.
 */
export const PROGRESS_THROTTLE_MS = 5_000;

/** Per-episode position, written even when nobody is signed in. */
export const PROGRESS_KEY_PREFIX = 'ch_progress:';

export interface LocalProgress {
t: number;
d: number;
at: number;
}

export function progressKey(animeId: string, episodeId: string | number): string {
return `${PROGRESS_KEY_PREFIX}${animeId}:${episodeId}`;
}

export function readLocalProgress(animeId: string, episodeId: string | number): LocalProgress | null {
if (typeof localStorage === 'undefined') return null;
try {
const raw = localStorage.getItem(progressKey(animeId, episodeId));
if (!raw) return null;
const parsed = JSON.parse(raw) as LocalProgress;
return typeof parsed?.t === 'number' && parsed.t > 0 ? parsed : null;
} catch {
return null;
}
}

export function writeLocalProgress(
animeId: string,
episodeId: string | number,
t: number,
d: number
): void {
if (typeof localStorage === 'undefined' || !(t > 0)) return;
try {
localStorage.setItem(
progressKey(animeId, episodeId),
JSON.stringify({ t, d, at: Date.now() } satisfies LocalProgress)
);
} catch {
// A full or blocked store must not break playback.
}
}

/** Halfway through is where a viewer is staying, and the minutes left are enough for a
 * cold scrape to finish before the next episode is clicked. */
export const PREFETCH_AT = 0.5;

/** True when the next episode is worth warming: halfway, a next exists, once per episode. */
export function shouldPrefetchNext(
time: number,
duration: number,
hasNext: boolean,
alreadyPrefetched: boolean,
saveData = false
): boolean {
if (alreadyPrefetched || !hasNext || saveData) return false;
if (!(duration > 0) || !(time > 0)) return false;
return time / duration >= PREFETCH_AT;
}

export interface ProgressRow {
animeId: string;
episodeId: string | number;
currentTime: number;
duration: number;
server: string;
language: 'sub' | 'dub';
}

export interface ProgressTarget {
animeId: string;
episodeId: string | number;
server: string;
language: 'sub' | 'dub';
}

export function createProgressSaver(options: {
target: () => ProgressTarget | null;
/** Stored position for the episode on screen; 0 when there is none. */
resumeAt: () => number;
/** `immediate` marks a flush, which must outlive the page. */
send: (row: ProgressRow, immediate: boolean) => Promise<unknown>;
/** Runs on every tick, ahead of the throttle: the local mirror. */
mirror?: (row: ProgressRow) => void;
}) {
let lastSave = 0;

return {
save(time: number, duration: number, immediate = false) {
if (time <= 0 && options.resumeAt() > 0) return;
const target = options.target();
if (!target) return;
const row: ProgressRow = {
animeId: target.animeId,
episodeId: target.episodeId,
currentTime: time,
duration,
server: target.server,
language: target.language
};
options.mirror?.(row);
const now = Date.now();
if (!immediate && now - lastSave < PROGRESS_THROTTLE_MS) return;
lastSave = now;
void options.send(row, immediate).catch(() => {
// A failed save must not break playback; the next tick retries.
});
},
/** Restarts the throttle window without writing. */
markSaved() {
lastSave = Date.now();
}
};
}
