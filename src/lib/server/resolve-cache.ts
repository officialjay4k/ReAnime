import { getEdgeCache } from './edge-cache';
import { pgEnabled, query, stateTable } from './pg';

/**
 * The pinned answer for one episode's source.
 *
 * A cold title costs whatever its providers cost: five seconds is normal, twelve is
 * possible, and no amount of client work makes that number smaller. So the answer is
 * computed once, ahead of the viewer, and kept where a Worker can read it in one query.
 * The pinned row holds the servers exactly as the resolve produced them, signed relay
 * paths included; the playlist is still flattened per request, because a playlist is
 * cheap for us and pinning it would pin an expiring CDN token into the database.
 */
const TABLE = stateTable().replace(/\.state$/, '.stream_pin');
const TTL_MINUTES = 1440;

export interface PinnedResolve {
	servers: unknown[];
	provider: string | null;
	at: number;
}

let ready = false;

const ensureTable = async (): Promise<void> => {
	if (ready) return;
	await query(
		`create table if not exists ${TABLE} (
			key text primary key,
			payload jsonb not null,
			created_at timestamptz not null default now()
		)`
	);
	ready = true;
};

export const pinKey = (anime: string, ep: number | string, lang: string): string =>
	`${anime}:${ep}:${lang}`;

/**
 * A pin is read on the request path, so the colo keeps its own copy for a minute:
 * one Postgres round trip per colo per key per minute, every other read a few
 * milliseconds off the edge cache. The row stays authoritative and a write replaces
 * the copy, so the worst case is a viewer served a pin that expired seconds ago.
 */
const edgeKey = (key: string): string => `https://ch.4kun.top/__pin/${encodeURIComponent(key)}`;
const EDGE_TTL = 600;

const readPinRow = async (key: string): Promise<PinnedResolve | null> => {
	if (!pgEnabled()) return null;
	try {
		const rows = await query<{ payload: PinnedResolve }>(
			`select payload from ${TABLE} where key = $1 and created_at > now() - ($2::text || ' minutes')::interval`,
			[key, String(TTL_MINUTES)]
		);
		return rows[0]?.payload ?? null;
	} catch {
		return null;
	}
};

export async function readPin(key: string): Promise<PinnedResolve | null> {
	const edge = getEdgeCache();
	if (edge) {
		try {
			const hit = await edge.match(edgeKey(key));
			if (hit) return (await hit.json()) as PinnedResolve;
		} catch {
			/* a cache miss is not an error */
		}
	}
	return readPinFresh(key);
}

/**
 * The row itself, never the colo's copy. A document that names every provider has to agree with
 * the pin that just landed in another colo, or the menu it draws is as old as that colo's cache.
 */
export async function readPinFresh(key: string): Promise<PinnedResolve | null> {
	const row = await readPinRow(key);
	const edge = getEdgeCache();
	if (row && edge) {
		try {
			await edge.put(
				edgeKey(key),
				new Response(JSON.stringify(row), {
					headers: {
						'content-type': 'application/json',
						'cache-control': `public, max-age=${EDGE_TTL}`
					}
				})
			);
		} catch {
			/* the next read pays the row again */
		}
	}
	return row;
}

export async function writePin(key: string, payload: PinnedResolve): Promise<void> {
	if (pgEnabled()) {
		try {
			await ensureTable();
			await query(
				`insert into ${TABLE} (key, payload, created_at) values ($1, $2::jsonb, now())
				 on conflict (key) do update set payload = $2::jsonb, created_at = now()`,
				[key, JSON.stringify(payload)]
			);
		} catch {
			/* a pin that cannot be written only costs the next viewer the cold path */
		}
	}
	const edge = getEdgeCache();
	if (!edge) return;
	try {
		await edge.put(
			edgeKey(key),
			new Response(JSON.stringify(payload), {
				headers: {
					'content-type': 'application/json',
					'cache-control': `public, max-age=${EDGE_TTL}`
				}
			})
		);
	} catch {
		/* the row still carries it */
	}
}

export async function clearPin(key: string): Promise<void> {
	const edge = getEdgeCache();
	if (edge) await edge.delete(edgeKey(key)).catch(() => undefined);
	if (!pgEnabled()) return;
	try {
		await query(`delete from ${TABLE} where key = $1`, [key]);
	} catch {
		/* nothing to clear */
	}
}

/** Rows the sweep has not touched recently are worth less than the space they take. */
export async function prunePins(): Promise<void> {
	if (!pgEnabled()) return;
	try {
		await query(`delete from ${TABLE} where created_at < now() - interval '2 days'`);
	} catch {
		/* the table may not exist yet */
	}
}
