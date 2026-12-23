/**
 * The resolve that made the reference player fast, ported.
 *
 * It called a long-lived process that imported these same provider modules and ran them
 * side by side with a deadline each; the first one to answer won and the rest were
 * abandoned. There was no API hop, no cold start and no fourteen-provider sweep, so a
 * cold title answered in one to two seconds and dub answered as fast as sub.
 *
 * We call the remote catalogue API today, which cold-starts, so a cold sub waits eight to
 * sixteen seconds and dub — which only the slower hosts carry — waits twenty-three. This
 * module is the same race in our own Worker: the provider code runs in-process, each host
 * has the deadline the reference gave it, and the first answer is returned immediately.
 */
import reanime from './providers/reanime.js';
import kaa from './providers/kickassanime.js';
import anikoto from './providers/anikoto.js';
import anizone from './providers/anizone.js';
import pahenime from './providers/pahenime.js';
import { seedMedia } from './core/anilist.js';

export interface V1Stream {
	url: string;
	quality?: string;
	type?: string;
	server?: string;
	subtitle?: string;
	[key: string]: unknown;
}

export interface V1Answer {
	provider: string;
	streams: V1Stream[];
	subtitles: unknown[];
	ms: number;
}

export interface V1Failure {
	provider: string;
	error: string;
	ms: number;
	status: number;
}

type Handler = { fetch(request: Request): Promise<Response> };

// The reference's deadlines, in the order it raced them: the host that answers in a
// second gets the tightest leash, and the one that needs five is asked last.
// Each host owns its own path shape: the id in it is theirs, not AniList's.
const PROVIDERS: {
	name: string;
	handler: Handler;
	deadline: number;
	path: (id: string, audio: string, ep: string) => string;
}[] = [
	{
		name: 'reanime',
		handler: reanime as Handler,
		deadline: 2_000,
		path: (id, audio, ep) => `/watch/${id}/${audio}/${ep}`
	},
	{
		name: 'kaa',
		handler: kaa as Handler,
		deadline: 3_000,
		path: (id, audio, ep) => `/watch/kaa/${id}/${audio}/kaa-${ep}`
	},
	{
		name: 'anizone',
		handler: anizone as Handler,
		deadline: 5_000,
		path: (id, audio, ep) => `/watch/anizone/${id}/${audio}/anizone-${ep}`
	},
	{
		name: 'pahenime',
		handler: pahenime as Handler,
		deadline: 5_000,
		path: (id, audio, ep) => `/watch/pahenime/${id}/${audio}/pahenime-${ep}`
	},
	{
		name: 'anikoto',
		handler: anikoto as Handler,
		deadline: 5_000,
		path: (id, audio, ep) => `/watch/anikoto/${id}/${audio}/anikoto-${ep}`
	}
];

/**
 * An identical resolve that is already running is shared instead of scraping the same
 * host twice. The entry holds plain data, never a promise: on Workers a promise created
 * by a request that has since answered can never settle in another request, and awaiting
 * it fails the whole call ("This promise was created by a request that has since ended").
 * A follower polls the entry with its own timers instead, which stay inside its request.
 */
const inflight = new Map<string, { started: number; value?: V1Answer | V1Failure }>();

/** Waits for another request's answer without ever awaiting its promise. */
async function waitForEntry(
	entry: { started: number; value?: V1Answer | V1Failure },
	ms: number
): Promise<V1Answer | V1Failure | null> {
	const until = Date.now() + ms;
	while (Date.now() < until) {
		if (entry.value) return entry.value;
		await new Promise((resolve) => setTimeout(resolve, 25));
	}
	return entry.value ?? null;
}
// A host that failed three times in a row is skipped for half a minute, so a broken
// provider costs nothing rather than costing its deadline on every request.
const breakers = new Map<string, { fails: number; openUntil: number }>();

function breaker(name: string) {
	let value = breakers.get(name);
	if (!value) {
		value = { fails: 0, openUntil: 0 };
		breakers.set(name, value);
	}
	return value;
}

function failed(name: string, status: number) {
	// A catalogue miss is not an outage: the host answered, the episode is not there.
	if (status === 404) {
		breaker(name).fails = 0;
		return;
	}
	const value = breaker(name);
	value.fails += 1;
	if (value.fails >= 3) {
		value.fails = 0;
		value.openUntil = Date.now() + 30_000;
	}
}

function answered(name: string) {
	const value = breaker(name);
	value.fails = 0;
	value.openUntil = 0;
}

async function resolveOne(
	name: string,
	handler: Handler,
	deadline: number,
	path: (id: string, audio: string, ep: string) => string,
	anilistId: string,
	audio: 'sub' | 'dub',
	episode: string
): Promise<V1Answer | V1Failure> {
	const key = `${name}:${anilistId}:${audio}:${episode}`;
	const running = inflight.get(key);
	if (running) {
		const shared = await waitForEntry(running, deadline + 250);
		// A leader whose request died leaves its entry unsettled; scraping here beats
		// making this viewer wait for a promise that can no longer resolve.
		if (shared) return shared;
	}

	const gate = breaker(name);
	if (gate.openUntil > Date.now())
		return { provider: name, error: 'circuit_open', ms: 0, status: 0 };

	const started = Date.now();
	const entry: { started: number; value?: V1Answer | V1Failure } = { started };
	const task = (async (): Promise<V1Answer | V1Failure> => {
		let timer: ReturnType<typeof setTimeout> | undefined;
		try {
			const response = await Promise.race([
				handler.fetch(new Request(`http://provider.local${path(anilistId, audio, episode)}`)),
				new Promise<never>((_, reject) => {
					timer = setTimeout(
						() => reject(Object.assign(new Error(`${name} deadline`), { status: 0 })),
						deadline
					);
				})
			]);
			if (!response.ok) {
				// The provider answers its own failures as `{error}` with a 500; that body is
				// the only place the real reason appears, so it travels with the failure.
				const body = await response.text().catch(() => '');
				throw Object.assign(new Error(`${name} HTTP ${response.status} ${body.slice(0, 160)}`), {
					status: response.status
				});
			}
			const data = (await response.json()) as {
				streams?: V1Stream[];
				subtitles?: unknown[];
			};
			const streams = Array.isArray(data?.streams) ? data.streams : [];
			if (!streams.length)
				throw Object.assign(new Error(`${name} has no streams`), { status: 404 });
			answered(name);
			return {
				provider: name,
				streams,
				subtitles: Array.isArray(data?.subtitles) ? data.subtitles : [],
				ms: Date.now() - started
			};
		} catch (error) {
			const status = Number((error as { status?: number })?.status) || 0;
			failed(name, status);
			return {
				provider: name,
				error: String((error as Error)?.message ?? error),
				ms: Date.now() - started,
				status
			};
		} finally {
			if (timer) clearTimeout(timer);
		}
	})();

	inflight.set(key, entry);
	const answer = await task;
	entry.value = answer;
	// Kept just long enough for a follower that was already waiting to read it.
	setTimeout(() => {
		if (inflight.get(key) === entry && entry.value) inflight.delete(key);
	}, 2_000);
	return answer;
}

const isAnswer = (value: V1Answer | V1Failure): value is V1Answer => 'streams' in value;

/**
 * Every host that can carry this episode, raced. `first` returns as soon as one answers,
 * which is what the player needs to paint a button and start a video; `all` waits for the
 * others so the menu can offer a second and third source, but never past the hard cap.
 * A slow host is abandoned, not waited for: its scrape still lands in its own cache, so the
 * next request for it is free.
 */
export async function resolveInProcess(
	anilistId: string,
	episode: string,
	audio: 'sub' | 'dub',
	options: { all?: boolean; capMs?: number; media?: unknown } = {}
): Promise<{ answers: V1Answer[]; failures: V1Failure[]; ms: number }> {
	// AniList answers this Worker's egress with a 403, so the metadata comes from our own
	// catalogue. Handing it in takes the lookup off the critical path entirely.
	if (options.media) seedMedia(options.media as never);
	const started = Date.now();
	const cap = options.capMs ?? 5_000;
	const answers: V1Answer[] = [];
	const failures: V1Failure[] = [];
	let remaining = PROVIDERS.length;
	let onFirst: (() => void) | null = null;
	let onAll: (() => void) | null = null;
	const first = new Promise<void>((resolve) => (onFirst = resolve));
	const all = new Promise<void>((resolve) => (onAll = resolve));

	for (const p of PROVIDERS) {
		void resolveOne(p.name, p.handler, p.deadline, p.path, anilistId, audio, episode).then(
			(value) => {
				if (isAnswer(value)) {
					answers.push(value);
					onFirst?.();
				} else failures.push(value);
				remaining -= 1;
				if (remaining === 0) onAll?.();
			}
		);
	}

	const snapshot = () => ({
		answers: [...answers],
		failures: [...failures],
		ms: Date.now() - started
	});
	const capHit = new Promise<null>((resolve) => setTimeout(() => resolve(null), cap));

	if (options.all) {
		await Promise.race([all, capHit]);
		return snapshot();
	}
	await Promise.race([first, capHit]);
	return snapshot();
}
