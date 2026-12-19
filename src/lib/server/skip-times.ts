/**
 * Intro and outro spans for an episode.
 *
 * The reference player draws these spans on its timeline and offers a skip
 * button while inside one; the timestamps come from a community database, so an
 * episode nobody has marked simply has no span and the heuristic takes over.
 */
import { getEdgeCache } from '$lib/server/edge-cache';

export interface SkipSpan {
	start: number;
	end: number;
}

export interface SkipTimes {
	intro: SkipSpan | null;
	outro: SkipSpan | null;
	source: 'aniskip' | 'none';
}

const CACHE_TTL = 6 * 60 * 60 * 1000;
const MISS_TTL = 60 * 1000;
const cache = new Map<string, { at: number; ttl: number; value: SkipTimes }>();
const NONE: SkipTimes = { intro: null, outro: null, source: 'none' };

const span = (value: unknown): SkipSpan | null => {
	const row = value as { interval?: { startTime?: unknown; endTime?: unknown } } | undefined;
	const start = Number(row?.interval?.startTime);
	const end = Number(row?.interval?.endTime);
	if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
	return { start: Math.max(0, start), end };
};

export async function skipTimesFor(
	malId: number | string | null | undefined,
	episode: number | string,
	duration = 0
): Promise<SkipTimes> {
	const mal = String(malId ?? '').trim();
	const ep = String(episode ?? '').trim();
	if (!/^\d+$/.test(mal) || !/^\d+$/.test(ep)) return NONE;

	const key = `${mal}:${ep}`;
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < hit.ttl) return hit.value;

	const edge = getEdgeCache();
	const edgeKey = `https://ch.4kun.top/__skip-cache/${mal}/${ep}`;
	if (edge) {
		try {
			const cached = await edge.match(edgeKey);
			if (cached) {
				const value = (await cached.json()) as SkipTimes;
				cache.set(key, { at: Date.now(), ttl: CACHE_TTL, value });
				return value;
			}
		} catch {
			/* an edge miss is not an error */
		}
	}

	let value = NONE;
	try {
		const query = new URLSearchParams({ 'types[]': 'op' });
		query.append('types[]', 'ed');
		query.set('episodeLength', String(duration > 0 ? Math.round(duration) : 1440));
		const res = await fetch(`https://api.aniskip.com/v2/skip-times/${mal}/${ep}?${query}`, {
			headers: {
				accept: 'application/json',
				'user-agent': 'Mozilla/5.0 (compatible; ReAnime/1.0; +https://ch.4kun.top)'
			},
			signal: AbortSignal.timeout(6000)
		});
		if (res.ok) {
			const data = (await res.json()) as { found?: boolean; results?: any[] };
			if (data?.found && Array.isArray(data.results)) {
				const intro = span(data.results.find((r) => r?.skipType === 'op'));
				const outro = span(data.results.find((r) => r?.skipType === 'ed'));
				if (intro || outro) value = { intro, outro, source: 'aniskip' };
			}
		}
	} catch {
		/* an unreachable skip database leaves the heuristic in charge */
	}

	// A miss is retried soon: the database may simply not have that episode yet.
	cache.set(key, { at: Date.now(), ttl: value.source === 'none' ? MISS_TTL : CACHE_TTL, value });
	if (edge && value.source !== 'none') {
		try {
			await edge.put(
				edgeKey,
				new Response(JSON.stringify(value), {
					headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=86400' }
				})
			);
		} catch {
			/* caching is an optimisation */
		}
	}
	return value;
}
