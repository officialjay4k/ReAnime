/**
 * v1's progress semantics, ported from `Watch.tsx` (`handleProgress`):
 *
 * - a normal tick is throttled to one write every 30 s;
 * - a flush (pagehide / visibility hidden) writes immediately, because the tab
 *   is going away and the last few seconds are otherwise lost;
 * - a `0` that arrives before the resume seek lands is dropped, otherwise it
 *   would overwrite the position the viewer is resuming from.
 */
export const PROGRESS_THROTTLE_MS = 30_000;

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
	send: (row: ProgressRow) => Promise<unknown>;
}) {
	let lastSave = 0;

	return {
		save(time: number, duration: number, immediate = false) {
			if (time <= 0 && options.resumeAt() > 0) return;
			const now = Date.now();
			if (!immediate && now - lastSave < PROGRESS_THROTTLE_MS) return;
			const target = options.target();
			if (!target) return;
			lastSave = now;
			void options
				.send({
					animeId: target.animeId,
					episodeId: target.episodeId,
					currentTime: time,
					duration,
					server: target.server,
					language: target.language
				})
				.catch(() => {
					// A failed save must not break playback; the next tick retries.
				});
		},
		/** Restarts the throttle window without writing. */
		markSaved() {
			lastSave = Date.now();
		}
	};
}
