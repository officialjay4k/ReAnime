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

const BASE = (process.env.V1_FLIX_URL?.trim() || 'https://reanime.cz').replace(/\/+$/, '');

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

/** Every embed the reference site offers for one episode, deduplicated. */
export async function v1Flix(
	anilistId: string | number,
	ep: string | number,
	budgetMs = 3_000
): Promise<FlixServer[]> {
	const id = String(anilistId ?? '').replace(/\D/g, '');
	const episode = String(ep ?? '').replace(/[^\d.]/g, '');
	if (!id || !episode) return [];
	try {
		const res = await fetch(`${BASE}/api/flix/${id}/${episode}`, {
			headers: { accept: 'application/json' },
			signal: AbortSignal.timeout(budgetMs)
		});
		if (!res.ok) return [];
		const body = (await res.json()) as { servers?: FlixRow[] };
		const seen = new Set<string>();
		const out: FlixServer[] = [];
		for (const row of body.servers ?? []) {
			const server = clean(row);
			if (!server) continue;
			const key = `${server.url}|${server.language}`;
			if (seen.has(key)) continue;
			seen.add(key);
			out.push(server);
		}
		return out;
	} catch {
		// An unreachable reference is a missing menu entry, not a broken page.
		return [];
	}
}
