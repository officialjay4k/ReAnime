/**
 * The provider players the reference site embeds.
 *
 * reanime.cz does not play HLS itself on the watch page: it asks
 * `/api/flix/<anilist id>/<ep>` for a list of `{serverName, dataLink, dataType}`
 * rows and puts the chosen one in an iframe, so the provider's own player runs
 * with its own tokens and its own headers. That is why their playback survives
 * hosts whose raw segments refuse us, and it is the behaviour this module
 * restores.
 *
 * The route answers a bare GET with no credential, and the same list is public
 * on the reference site, so nothing here reads a secret.
 */

import { edgeGet, edgePut } from '$lib/server/edge-cache';

const BASE = (process.env.V1_FLIX_URL?.trim() || 'https://reanime.cz').replace(/\/+$/, '');

/** How long a colo keeps one episode's provider list before asking the reference again. */
const FLIX_EDGE_TTL = 600;

export interface FlixServer {
	name: string;
	url: string;
	language: 'sub' | 'dub';
	softsub: boolean;
}

interface FlixRow {
	serverName?: string;
	dataLink?: string;
	dataType?: string;
	softsub?: boolean;
}

const clean = (row: FlixRow): FlixServer | null => {
	const url = String(row.dataLink ?? '').trim();
	const name = String(row.serverName ?? '').trim();
	if (!/^https?:\/\//i.test(url) || !name) return null;
	return {
		name,
		url,
		language: row.dataType === 'dub' ? 'dub' : 'sub',
		softsub: Boolean(row.softsub)
	};
};

const decode = (rows: FlixRow[]): FlixServer[] => {
	const seen = new Set<string>();
	const out: FlixServer[] = [];
	for (const row of rows) {
		const server = clean(row);
		if (!server) continue;
		const key = `${server.url}|${server.language}`;
		if (seen.has(key)) continue;
		seen.add(key);
		out.push(server);
	}
	return out;
};

/** Every embed the reference site offers for one episode, deduplicated. */
export async function v1Flix(
	anilistId: string | number,
	ep: string | number,
	budgetMs = 3_000
): Promise<FlixServer[]> {
	const id = String(anilistId ?? '').replace(/\D/g, '');
	const episode = String(ep ?? '').replace(/[^\d.]/g, '');
	if (!id || !episode) return [];
	// The colo copy is what keeps the menu under a second for everyone after the first
	// viewer: the reference's own answer takes longer than a viewer should ever wait.
	const edgeKey = `https://ch.4kun.top/__flix/${id}/${episode}`;
	const cached = await edgeGet(edgeKey);
	if (cached) {
		try {
			const held = decode(((await cached.json()) as { servers?: FlixRow[] }).servers ?? []);
			if (held.length) return held;
		} catch {
			/* a torn entry is a miss */
		}
	}
	try {
		const res = await fetch(`${BASE}/api/flix/${id}/${episode}`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(budgetMs)
		});
		if (!res.ok) return [];
		const body = (await res.json()) as { servers?: FlixRow[] };
		const out = decode(body.servers ?? []);
		if (out.length)
			await edgePut(
				edgeKey,
				new Response(JSON.stringify({ servers: body.servers ?? [] }), {
					headers: {
						'content-type': 'application/json',
						'cache-control': `public, max-age=${FLIX_EDGE_TTL}`
					}
				})
			);
		return out;
	} catch {
		// An unreachable reference is a missing menu entry, not a broken page.
		return [];
	}
}
