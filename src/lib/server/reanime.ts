import { extractFlixcloud } from './extractors/flixcloud';

/**
 * Re:ANIME, resolved here instead of through the resolver host.
 *
 * The upstream API asks reanime.to for the episode's embed links and then fetches the
 * flixcloud embed to decode the manifest. Both hops answer a normal host in a few hundred
 * milliseconds, but the resolver host gets `403` on the embed and takes thirty seconds to
 * give up, so the provider never reached the menu. The two requests are cheap and the
 * decoder is a pure function, so the Worker does them itself and re:anime becomes the
 * fastest provider instead of the slowest.
 *
 * `https://reanime.to/api/flix/<anilistId>/<ep>` needs no title search: it is keyed on the
 * AniList id the rest of the resolver already speaks, and it lists sub and dub embeds
 * together, so one call answers both audio rows.
 */
const BASE = 'https://reanime.to';
const FLIX = 'https://flixcloud.cc';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const HEADERS = { 'user-agent': UA, accept: 'application/json, */*' };
const EMBED_TIMEOUT_MS = Number(process.env.REANIME_EMBED_TIMEOUT_MS ?? 6_000);

/** One row in the shape the rest of the resolver already speaks (`/watch` stream rows). */
export type ReanimeRow = {
	url: string;
	type: 'hls' | 'mp4';
	server: string;
	key?: string;
	playlist_key?: string;
	referer?: string;
	subtitles?: { url: string; label?: string; srclang?: string; default?: boolean }[];
};

type FlixServer = { serverName?: string; dataLink?: string; dataType?: string };

const priority = (name: string): number => (name === 'HD-1' ? 0 : name === 'HD-2' ? 1 : 2);

const fetchJson = async (url: string, timeoutMs: number): Promise<any> => {
	const res = await fetch(url, { headers: HEADERS, signal: AbortSignal.timeout(timeoutMs) });
	if (!res.ok) throw new Error(`flix ${res.status}`);
	return res.json();
};

const embedRows = async (server: FlixServer, language: 'sub' | 'dub'): Promise<ReanimeRow | null> => {
	if (!server.dataLink) return null;
	const res = await fetch(server.dataLink, {
		headers: { ...HEADERS, referer: `${BASE}/` },
		signal: AbortSignal.timeout(EMBED_TIMEOUT_MS)
	});
	if (!res.ok) throw new Error(`embed ${res.status}`);
	// The vendored decoder is untyped (`@ts-nocheck`), so its options bag is widened here.
	const stream = await extractFlixcloud(await res.text(), {
		apiBase: FLIX,
		headers: HEADERS,
		referer: `${BASE}/`
	} as any);
	if (!stream?.url) return null;
	const subtitles = Array.isArray(stream.subtitles)
		? stream.subtitles
				.filter((track: any) => track?.url)
				.map((track: any) => ({
					url: String(track.url),
					label: String(track.label ?? track.language ?? track.srclang ?? 'Subtitles'),
					srclang: String(track.srclang ?? track.language ?? 'en'),
					default: Boolean(track.default)
				}))
		: [];
	return {
		url: String(stream.url),
		type: /\.mp4(\?|$)/i.test(String(stream.url)) ? 'mp4' : 'hls',
		server: String(server.serverName ?? 'HD-1'),
		playlist_key: stream.playlist_key ? String(stream.playlist_key) : undefined,
		key: stream.key ? String(stream.key) : undefined,
		// The manifest itself is served by the flixcloud CDN, which wants that origin.
		referer: `${FLIX}/`,
		subtitles
	};
};

export async function reanimeRows(
	anilistId: string,
	ep: string,
	language: 'sub' | 'dub'
): Promise<ReanimeRow[]> {
	const data = await fetchJson(`${BASE}/api/flix/${anilistId}/${ep}`, EMBED_TIMEOUT_MS);
	const wanted = language === 'sub' ? ['sub', 's-sub'] : ['dub', 's-dub'];
	const servers: FlixServer[] = (Array.isArray(data?.servers) ? data.servers : [])
		.filter((server: FlixServer) => wanted.includes(String(server.dataType ?? '')))
		.sort((a: FlixServer, b: FlixServer) => priority(String(a.serverName)) - priority(String(b.serverName)));
	// Two embeds are enough: HD-1 and HD-2 are the same encode on different hosts, and a
	// third costs another round trip for a button nobody reaches.
	const rows = await Promise.all(
		servers.slice(0, 2).map((server) => embedRows(server, language).catch(() => null))
	);
	return rows.filter(Boolean) as ReanimeRow[];
}
