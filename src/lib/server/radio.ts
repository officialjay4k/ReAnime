/**
 * Global-chat radio. The station is ours: it starts empty and only ever plays
 * tracks this deployment's members request. Nothing is pre-seeded.
 */
export interface Track {
	title: string;
	artist: string;
	source: string;
	requester: string | null;
	art: string;
	duration: number;
}

let current: Track | null = null;
let queue: Track[] = [];
let history: Track[] = [];
let startedAt = 0;

const HISTORY_LIMIT = 20;

/** The station has no scheduler, so finished tracks are rolled over whenever
 *  anyone reads the state — that keeps "Just played" real without a timer. */
function advance() {
	while (current && Date.now() - startedAt >= current.duration * 1000) {
		history = [current, ...history].slice(0, HISTORY_LIMIT);
		current = queue.shift() ?? null;
		startedAt = current ? Date.now() : 0;
	}
}

export const radio = {
	get state(): {
		now: (Track & { elapsed: number; listeners: number }) | null;
		queue: Track[];
		played: Track[];
		listeners: number;
	} {
		advance();
		if (!current) return { now: null, queue: [], played: history, listeners: 0 };
		const elapsed = Math.min(current.duration, Math.floor((Date.now() - startedAt) / 1000));
		return {
			now: { ...current, elapsed, listeners: 0 },
			queue: [...queue],
			played: history,
			listeners: 0
		};
	},
	request(title: string, artist: string, requester: string) {
		queue = [
			...queue,
			{ title, artist, source: 'requested', requester, art: '#202028', duration: 210 }
		];
		if (!current) {
			current = queue.shift() ?? null;
			startedAt = Date.now();
		}
	},
	tune() {
		return { live: Boolean(current) };
	}
};
