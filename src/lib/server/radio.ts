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
	album?: string;
	stream?: string;
	live?: boolean;
}

/**
 * Between requests the station relays a real public broadcast, so the widget has
 * something genuine to show. Radio Paradise publishes its now-playing as JSON and
 * allows direct playback; nothing here is invented, and member requests still
 * take priority over the relay.
 */
const RELAY = {
	station: 'Radio Paradise',
	stream: 'https://stream.radioparadise.com/aac-128',
	now: 'https://api.radioparadise.com/api/now_playing?chan=0',
	// The API reports elapsed time only, so the dial assumes a typical track length.
	assumedDuration: 240
};

let relay: { track: Track; startedAt: number } | null = null;
let relayFetchedAt = 0;

async function refreshRelay() {
	if (relay && Date.now() - relayFetchedAt < 30_000) return;
	relayFetchedAt = Date.now();
	try {
		const res = await fetch(RELAY.now, {
			headers: {
				'user-agent': 'Mozilla/5.0 (compatible; ReAnime/1.0)',
				accept: 'application/json'
			},
			signal: AbortSignal.timeout(4000)
		});
		if (!res.ok) return;
		const data = (await res.json()) as {
			title?: string;
			artist?: string;
			album?: string;
			cover_med?: string;
			cover?: string;
			time?: number;
		};
		if (!data?.title) return;
		relay = {
			track: {
				title: data.title,
				artist: data.artist ?? '',
				album: data.album ?? '',
				art: data.cover_med || data.cover || '#202028',
				duration: RELAY.assumedDuration,
				source: RELAY.station,
				requester: null,
				stream: RELAY.stream,
				live: true
			},
			startedAt: Date.now() - (data.time ?? 0) * 1000
		};
	} catch {
		/* keep the last known track */
	}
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

/** Tests drive the relay boundary without touching the network. */
export function __resetRelay() {
	relay = null;
	relayFetchedAt = 0;
}

export const radio = {
	async state(): Promise<{
		now: (Track & { elapsed: number; listeners: number }) | null;
		queue: Track[];
		played: Track[];
		listeners: number;
	}> {
		advance();
		if (current) {
			const elapsed = Math.min(current.duration, Math.floor((Date.now() - startedAt) / 1000));
			return {
				now: { ...current, elapsed, listeners: 0 },
				queue: [...queue],
				played: history,
				listeners: 0
			};
		}
		await refreshRelay();
		if (!relay) return { now: null, queue: [], played: history, listeners: 0 };
		const elapsed = Math.min(
			relay.track.duration,
			Math.max(0, Math.floor((Date.now() - relay.startedAt) / 1000))
		);
		return {
			now: { ...relay.track, elapsed, listeners: 0 },
			queue: [],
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
