import { fetchManifest } from './anivexa';

/**
 * Turn a master playlist into the media playlist the player would have reached in two
 * more round trips.
 *
 * The player used to ask us for the master, parse it, then ask for the variant, then ask
 * for the first segment: three requests, each waiting for the last, on a connection that
 * has to be established and warmed first. The two playlist fetches are cheap for us (one
 * CDN request each, no browser involved) and they are the two the viewer actually feels,
 * so the resolve answer now carries the variant already rewritten to our segment relay.
 *
 * Only masters are flattened. A provider that hands out a media playlist directly is
 * returned unchanged, because there is nothing to choose between.
 */
const variantOf = (master: string): string | null => {
	const lines = master.split(/\r?\n/);
	let best: { bandwidth: number; uri: string } | null = null;
	for (let i = 0; i < lines.length; i += 1) {
		const line = lines[i];
		if (!line.startsWith('#EXT-X-STREAM-INF')) continue;
		const match = /BANDWIDTH=(\d+)/.exec(line);
		const bandwidth = match ? Number(match[1]) : 0;
		const uri = lines.slice(i + 1).find((entry) => entry.trim() && !entry.startsWith('#'));
		if (!uri) continue;
		if (!best || bandwidth > best.bandwidth) best = { bandwidth, uri: uri.trim() };
	}
	return best?.uri ?? null;
};

/** The upstream URL behind one of our relay paths, or null when it is already absolute. */
export const upstreamOfRelay = (line: string): string | null => {
	const query = line.slice(line.indexOf('?') + 1);
	const raw = new URLSearchParams(query).get('u');
	if (!raw) return null;
	try {
		return Buffer.from(raw, 'base64url').toString('utf8');
	} catch {
		return null;
	}
};

type Flattened = { manifest: string; flat: boolean };

/**
 * A media playlist that ends in `#EXT-X-ENDLIST` is the whole episode: the segment list
 * cannot grow, so the text is worth keeping. Without the memo every resolve - including
 * every pinned one, which exists to be cheap - paid two upstream round trips (measured
 * 1.8-2.6 s) before it could answer. Signed segment URLs are built per response from this
 * text, so a memo entry carries no signature that can age.
 */
const MEMO_TTL_MS = Number(process.env.STREAM_FLAT_MEMO_MS ?? 5 * 60_000);
const MEMO_MAX = 300;
const memo = new Map<string, { at: number; value: Flattened }>();

/** The token in a provider URL rotates; the file it names does not. */
const memoKey = (url: string): string => {
	try {
		const parsed = new URL(url);
		return `${parsed.host}${parsed.pathname}`;
	} catch {
		return url;
	}
};

const complete = (text: string): boolean => /#EXT-X-ENDLIST/.test(text);

const edgeStore = (): Cache | null => {
	const store = (globalThis as { caches?: { default?: Cache } }).caches?.default;
	return store ?? null;
};

const edgeRequest = (key: string): Request =>
	new Request(`https://flat.internal/${encodeURIComponent(key)}`, { method: 'GET' });

const remember = (key: string, value: Flattened): void => {
	if (memo.size >= MEMO_MAX) memo.clear();
	memo.set(key, { at: Date.now(), value });
};

const readEdge = async (key: string): Promise<Flattened | null> => {
	const store = edgeStore();
	if (!store) return null;
	try {
		const hit = await store.match(edgeRequest(key));
		return hit ? ((await hit.json()) as Flattened) : null;
	} catch {
		return null;
	}
};

const writeEdge = (key: string, value: Flattened): void => {
	const store = edgeStore();
	if (!store) return;
	try {
		void store
			.put(
				edgeRequest(key),
				new Response(JSON.stringify(value), {
					headers: {
						'content-type': 'application/json',
						'cache-control': `max-age=${Math.floor(MEMO_TTL_MS / 1000)}`
					}
				})
			)
			.catch(() => {});
	} catch {
		// A cache that refuses the write costs a round trip, not an answer.
	}
};

export async function flattenManifest(
	url: string,
	playlistKey?: string,
	referer?: string
): Promise<Flattened> {
	const key = memoKey(url);
	const fresh = memo.get(key);
	if (fresh && Date.now() - fresh.at < MEMO_TTL_MS) return fresh.value;
	const shared = await readEdge(key);
	if (shared) {
		remember(key, shared);
		return shared;
	}
	const master = await fetchManifest(url, playlistKey, referer);
	if (!/#EXT-X-STREAM-INF/.test(master)) return { manifest: master, flat: false };
	const variant = variantOf(master);
	const upstream = variant ? upstreamOfRelay(variant) : null;
	if (!upstream) return { manifest: master, flat: false };
	try {
		const media = await fetchManifest(upstream, playlistKey, referer);
		const value = { manifest: media, flat: true };
		if (complete(media)) {
			remember(key, value);
			writeEdge(key, value);
		}
		return value;
	} catch {
		return { manifest: master, flat: false };
	}
}
