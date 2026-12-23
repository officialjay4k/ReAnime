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

/** Per-episode position, written even when nobody is signed in. The key and the
 *  payload are the site's own: `<prefix><animeId>:<episodeId>` holding
 *  `{ currentTime, duration, timestamp, episodeNumber, server, language }`, so a
 *  guest who watched before signing in still finds their place. */
export const PROGRESS_KEY_PREFIX = 'project_r_progress:';

/** Keys written by the earlier build; read once so nothing is lost on upgrade. */
const LEGACY_PREFIX = 'ch_progress:';

export interface LocalProgress {
currentTime: number;
duration: number;
timestamp: number;
episodeNumber?: number;
server?: string;
language?: string;
}

/** Where the site's resume button points, and how far through the episode it is. */
export interface ResumePoint {
animeId: string;
episodeId: string;
episodeNumber: number;
pct: number;
next: boolean;
server?: string;
language?: string;
duration: number;
currentTime: number;
}

/** Past this share of the episode, the button offers the next one instead. */
export const RESUME_THRESHOLD = 92;

const normalizeId = (id: string): string => {
const lower = (id || '').toLowerCase();
const tail = lower.split('-').pop() ?? '';
return /^[abcdefghjkmnpqrstuvwxyz23456789]{6}$/.test(tail) ? tail : lower;
};

export function progressKey(animeId: string, episodeId: string | number): string {
return `${PROGRESS_KEY_PREFIX}${animeId}:${episodeId}`;
}

export function readLocalProgress(animeId: string, episodeId: string | number): LocalProgress | null {
if (typeof localStorage === 'undefined') return null;
try {
const raw =
localStorage.getItem(progressKey(animeId, episodeId)) ??
localStorage.getItem(`${LEGACY_PREFIX}${animeId}:${episodeId}`);
if (!raw) return null;
const parsed = JSON.parse(raw) as Partial<LocalProgress> & { t?: number; d?: number; at?: number };
if (typeof parsed?.currentTime === 'number') {
return parsed.currentTime > 0 ? (parsed as LocalProgress) : null;
}
// Shape written before the key moved to the site's own format.
if (typeof parsed?.t === 'number' && parsed.t > 0) {
return { currentTime: parsed.t, duration: parsed.d ?? 0, timestamp: parsed.at ?? 0 };
}
return null;
} catch {
return null;
}
}

export function writeLocalProgress(
animeId: string,
episodeId: string | number,
currentTime: number,
duration: number,
extra: { episodeNumber?: number; server?: string; language?: string } = {}
): void {
if (typeof localStorage === 'undefined' || !(currentTime > 0)) return;
try {
const row: LocalProgress = {
currentTime,
duration: duration > 0 ? duration : 0,
timestamp: Date.now(),
episodeNumber:
extra.episodeNumber ?? (Number(String(episodeId).replace(/^ep-/i, '')) || undefined),
server: extra.server,
language: extra.language
};
localStorage.setItem(progressKey(animeId, episodeId), JSON.stringify(row));
} catch {
// A full or blocked store must not break playback.
}
}

/** Every episode this device has a position for, newest first. */
export function allLocalProgress(): (LocalProgress & { animeId: string; episodeId: string })[] {
if (typeof localStorage === 'undefined') return [];
const rows: (LocalProgress & { animeId: string; episodeId: string })[] = [];
try {
for (const key of Object.keys(localStorage)) {
if (!key.startsWith(PROGRESS_KEY_PREFIX)) continue;
const [, animeId, episodeId] = key.split(':');
if (!animeId || !episodeId) continue;
const raw = localStorage.getItem(key);
if (!raw) continue;
const parsed = JSON.parse(raw) as LocalProgress;
if (typeof parsed?.currentTime !== 'number' || !(parsed.currentTime > 0)) continue;
rows.push({ ...parsed, animeId, episodeId });
}
} catch {
return rows;
}
return rows.sort((a, b) => (b.timestamp ?? 0) - (a.timestamp ?? 0));
}

/** The newest position for one anime, across every episode key we hold for it. */
export function latestForAnime(
animeId: string
): (LocalProgress & { animeId: string; episodeId: string }) | null {
const wanted = normalizeId(animeId);
return allLocalProgress().find((row) => normalizeId(row.animeId) === wanted) ?? null;
}

/** Where a stored position should drop the playhead.

 *  The same 92% line the resume button uses decides this: a position inside the
 *  closing stretch means the episode was finished, so opening it again starts from
 *  the top instead of replaying the last seconds and ending on the credits. */
export function resumeStart(
row: { currentTime?: number; duration?: number } | null | undefined
): number {
const time = Number(row?.currentTime ?? 0);
const duration = Number(row?.duration ?? 0);
if (!Number.isFinite(time) || time <= 0) return 0;
if (duration > 0 && time >= duration * (RESUME_THRESHOLD / 100)) return 0;
return time;
}

/** What the resume button should offer: this episode at `pct`, or the next one when
 *  the last is essentially finished. */
export function resumePoint(animeId: string, lastEpisode = 0): ResumePoint | null {
const row = latestForAnime(animeId);
if (!row) return null;
const episodeNumber = Number(row.episodeNumber) || Number(String(row.episodeId).replace(/^ep-/i, '')) || 1;
const pct =
row.duration > 0 ? Math.min(100, (Number(row.currentTime) / Number(row.duration)) * 100) : 0;
if (pct >= RESUME_THRESHOLD) {
if (lastEpisode > episodeNumber) {
return {
animeId,
episodeId: String(episodeNumber + 1),
episodeNumber: episodeNumber + 1,
pct: 0,
next: true,
server: row.server,
language: row.language,
duration: 0,
currentTime: 0
};
}
return null;
}
return {
animeId,
episodeId: row.episodeId,
episodeNumber,
pct,
next: false,
server: row.server,
language: row.language,
duration: row.duration,
currentTime: row.currentTime
};
}

/** "12m left" under a minute rounds up, so it never reads "0s left". */
export function timeLeftLabel(currentTime: number, duration: number): string {
const left = Math.max(0, (duration || 0) - (currentTime || 0));
if (left < 60) return `${Math.max(1, Math.round(left))}s left`;
const minutes = Math.round(left / 60);
if (minutes < 60) return `${minutes}m left`;
return `${Math.floor(minutes / 60)}h ${minutes % 60}m left`;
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

/** Forget this device's position for one anime, every episode of it. */
export function clearLocalProgress(animeId: string): void {
if (typeof localStorage === 'undefined') return;
const wanted = normalizeId(animeId);
try {
for (const key of Object.keys(localStorage)) {
if (!key.startsWith(PROGRESS_KEY_PREFIX)) continue;
const [, keyed] = key.split(':');
if (keyed && normalizeId(keyed) === wanted) localStorage.removeItem(key);
}
} catch {
// Nothing to clean up if the store is unreadable.
}
}
