import { resolverBase } from './anivexa';

/**
 * What each provider actually carries for a title, asked before any stream is resolved.
 *
 * `/episodes/<provider>/<anilistId>` answers with that provider's own episode list split
 * into sub and dub, so the counts are the provider's, not a guess from AniList's `dubbed`
 * flag — that flag says the *series* has a dub somewhere, not that this episode is dubbed
 * on this host.
 *
 * Ten hosts are asked at once and the slowest one used to set the latency of the whole
 * call (3.5 s on production, on every watch page, because a title nobody carries was never
 * remembered). The answer is advisory — it feeds a badge — so the call now stops at a soft
 * budget with whatever has landed, keeps every host's answer on its own clock, and lets
 * the rest finish into that store so the next caller reads a complete list.
 */
export type ProviderAvailability = { provider: string; sub: number; dub: number; ms: number };

// Nine seconds was the old deadline and it was the slowest thing on the watch page.
const DEADLINE_MS = Number(process.env.STREAM_AVAILABILITY_TIMEOUT_MS ?? 3_500);
// How long the caller waits before answering with the hosts that have landed. A badge
// that arrives late is worse than one that is missing.
const SOFT_MS = Number(process.env.STREAM_AVAILABILITY_SOFT_MS ?? 1_200);
// A complete answer changes at most once a week.
const TTL_MS = Number(process.env.STREAM_AVAILABILITY_TTL_MS ?? 30 * 60_000);
// A partial answer is worth keeping only long enough that a burst of viewers does not each
// start the same ten requests; the background pass replaces it within seconds.
const PARTIAL_TTL_MS = Number(process.env.STREAM_AVAILABILITY_PARTIAL_TTL_MS ?? 60_000);
// Serve the old list while the new one is fetched, so a refresh never shows as a wait.
const STALE_MS = 5 * 60_000;
// A host that answered is reused for half an hour; a host that carried nothing for five
// minutes, because "this host does not have this title" is the expensive one to re-ask.
const HOST_TTL_MS = 30 * 60_000;
const HOST_EMPTY_TTL_MS = 5 * 60_000;
const EMPTY_TTL_MS = 5 * 60_000;

// The hosts that answered the episode probe in under eight seconds. The others either
// hang or carry nothing, and asking them would only lengthen the wait.
const ASKED = (
	process.env.STREAM_AVAILABILITY_PROVIDERS ??
	'reanime,anihq,anikoto,animegg,anipm,animeheaven,mmani,anizone,animenosub,animesalt'
)
	.split(',')
	.map((name) => name.trim())
	.filter(Boolean);

type HostRow = { at: number; ttl: number; value: ProviderAvailability | null };

// `full` marks a complete pass: only a complete answer is worth refreshing behind the
// request, because a partial one is already waiting on its own background pass.
const memo = new Map<
	string,
	{ at: number; ttl: number; full: boolean; value: ProviderAvailability[] }
>();
const hosts = new Map<string, HostRow>();
const refreshing = new Set<string>();

/** Counters for `/api/v1/stream/diagnostics`; cheap, aggregate, no titles. */
export const availabilityStats = {
	calls: 0,
	memoHits: 0,
	staleServes: 0,
	partial: 0,
	complete: 0,
	empty: 0,
	hostAsks: 0,
	hostErrors: 0,
	lastMs: 0,
	lastFullMs: 0
};

const count = (value: unknown): number => (Array.isArray(value) ? value.length : 0);

async function askOne(provider: string, anilistId: string): Promise<ProviderAvailability | null> {
	const key = `${anilistId}:${provider}`;
	const hit = hosts.get(key);
	if (hit && Date.now() - hit.at < hit.ttl) return hit.value;
	const started = Date.now();
	availabilityStats.hostAsks += 1;
	try {
		const res = await fetch(`${resolverBase()}/episodes/${provider}/${anilistId}`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(DEADLINE_MS)
		});
		if (!res.ok) {
			// A host that answered "no" is not an outage: it is a fact about this
			// title, and the short clock keeps it from being asked again for a while.
			availabilityStats.hostErrors += 1;
			hosts.set(key, { at: Date.now(), ttl: HOST_EMPTY_TTL_MS, value: null });
			return null;
		}
		const data: any = await res.json();
		const episodes = data?.[provider]?.episodes ?? null;
		if (!episodes) {
			hosts.set(key, { at: Date.now(), ttl: HOST_EMPTY_TTL_MS, value: null });
			return null;
		}
		const row = {
			provider,
			sub: count(episodes.sub),
			dub: count(episodes.dub),
			ms: Date.now() - started
		};
		hosts.set(key, { at: Date.now(), ttl: HOST_TTL_MS, value: row });
		return row;
	} catch {
		availabilityStats.hostErrors += 1;
		// A timeout is not evidence that the host carries nothing: a short clock, not
		// half an hour, so the next viewer asks again.
		hosts.set(key, { at: Date.now(), ttl: HOST_EMPTY_TTL_MS, value: null });
		return null;
	}
}

const ordered = (rows: ProviderAvailability[]): ProviderAvailability[] => {
	const at = new Map(rows.map((row) => [row.provider, row]));
	return ASKED.map((provider) => at.get(provider)).filter(Boolean) as ProviderAvailability[];
};

async function collect(anilistId: string, wait: number): Promise<ProviderAvailability[]> {
	const started = Date.now();
	const landed: ProviderAvailability[] = [];
	let outstanding = ASKED.length;
	let finish: () => void = () => {};
	const all = new Promise<void>((resolve) => (finish = resolve));
	for (const provider of ASKED) {
		void askOne(provider, anilistId).then((row) => {
			if (row) landed.push(row);
			outstanding -= 1;
			if (outstanding === 0) finish();
		});
	}
	const budget = new Promise<null>((resolve) => setTimeout(() => resolve(null), wait));
	const inTime = await Promise.race([all.then(() => true), budget]);
	const now = Date.now();
	availabilityStats.lastMs = now - started;
	if (inTime) {
		const value = ordered(landed);
		memo.set(anilistId, {
			at: now,
			ttl: value.length ? TTL_MS : EMPTY_TTL_MS,
			full: true,
			value
		});
		availabilityStats.complete += 1;
		if (!value.length) availabilityStats.empty += 1;
		availabilityStats.lastFullMs = now - started;
		return value;
	}
	// The rest keep running into the host store, and the completed pass replaces this
	// partial so the next caller reads every host instead of the first three.
	const partial = ordered(landed);
	memo.set(anilistId, { at: now, ttl: PARTIAL_TTL_MS, full: false, value: partial });
	availabilityStats.partial += 1;
	void all.then(() => {
		if (outstanding) return;
		const value = ordered(landed);
		if (value.length > partial.length)
			memo.set(anilistId, { at: Date.now(), ttl: TTL_MS, full: true, value });
	});
	return partial;
}

export async function providerAvailability(anilistId: string): Promise<ProviderAvailability[]> {
	availabilityStats.calls += 1;
	const hit = memo.get(anilistId);
	const now = Date.now();
	if (hit && now - hit.at < hit.ttl) {
		availabilityStats.memoHits += 1;
		// Near the end of its life the list is served and refreshed behind the
		// request, so the wait never lands on a viewer.
		if (hit.full && now - hit.at > hit.ttl - STALE_MS && !refreshing.has(anilistId)) {
			availabilityStats.staleServes += 1;
			refreshing.add(anilistId);
			void collect(anilistId, SOFT_MS).finally(() => refreshing.delete(anilistId));
		}
		return hit.value;
	}
	return collect(anilistId, SOFT_MS);
}

/** Test seam: forget every memo so a suite starts from a cold worker. */
export function resetAvailabilityMemo(): void {
	memo.clear();
	hosts.clear();
	refreshing.clear();
	for (const key of Object.keys(availabilityStats) as (keyof typeof availabilityStats)[])
		availabilityStats[key] = 0;
}
