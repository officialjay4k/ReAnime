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
const TTL_MINUTES = 45;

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

export async function readPin(key: string): Promise<PinnedResolve | null> {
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
}

export async function writePin(key: string, payload: PinnedResolve): Promise<void> {
	if (!pgEnabled()) return;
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

export async function clearPin(key: string): Promise<void> {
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
