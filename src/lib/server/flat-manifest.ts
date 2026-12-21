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

export async function flattenManifest(
	url: string,
	playlistKey?: string,
	referer?: string
): Promise<{ manifest: string; flat: boolean }> {
	const master = await fetchManifest(url, playlistKey, referer);
	if (!/#EXT-X-STREAM-INF/.test(master)) return { manifest: master, flat: false };
	const variant = variantOf(master);
	const upstream = variant ? upstreamOfRelay(variant) : null;
	if (!upstream) return { manifest: master, flat: false };
	try {
		const media = await fetchManifest(upstream, playlistKey, referer);
		return { manifest: media, flat: true };
	} catch {
		return { manifest: master, flat: false };
	}
}
