/**
 * Staff filter recall.
 *
 * The detail snapshot behind `filter-index.json` only covers the titles the
 * mirror captured, so a name that worked on 500 titles upstream matched a
 * couple of dozen here. AniList publishes every credit a person has, so a
 * filtered search resolves the name upstream once, maps the media ids onto our
 * catalogue and caches the answer on disk. Names we cannot resolve in time
 * fall back to the snapshot, which is what the site did before.
 */
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { dataDir } from '$lib/server/db';
import { catalog } from '$lib/server/store';

const ENDPOINT = 'https://graphql.anilist.co';
const HIT_TTL_MS = 30 * 24 * 60 * 60_000;
const MISS_TTL_MS = 24 * 60 * 60_000;
const MAX_PAGES = 40;

interface Entry {
	at: number;
	anilist: number[];
}

let anilistToAnime: Map<number, string> | null = null;

function idMap(): Map<number, string> {
	if (!anilistToAnime) {
		anilistToAnime = new Map();
		for (const anime of catalog().anime) {
			const id = Number((anime as { anilist_id?: number }).anilist_id);
			if (Number.isFinite(id) && id > 0) anilistToAnime.set(id, anime.anime_id);
		}
	}
	return anilistToAnime;
}

// Workers have no writable disk, so each isolate also keeps what it resolved.
const memory = new Map<string, Entry>();

const cachePath = (name: string) => {
	const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 60);
	const digest = createHash('sha1').update(name.toLowerCase()).digest('hex').slice(0, 8);
	return join(dataDir(), 'credits', `${slug}-${digest}.json`);
};

function read(name: string): Entry | null {
	const kept = memory.get(name.toLowerCase());
	if (kept && Date.now() - kept.at < (kept.anilist.length ? HIT_TTL_MS : MISS_TTL_MS)) return kept;
	try {
		const path = cachePath(name);
		if (!existsSync(path)) return null;
		const entry = JSON.parse(readFileSync(path, 'utf8')) as Entry;
		const ttl = entry.anilist?.length ? HIT_TTL_MS : MISS_TTL_MS;
		if (!entry.at || Date.now() - entry.at > ttl) return null;
		return entry;
	} catch {
		return null;
	}
}

function write(name: string, anilist: number[]) {
	memory.set(name.toLowerCase(), { at: Date.now(), anilist });
	try {
		const path = cachePath(name);
		mkdirSync(join(dataDir(), 'credits'), { recursive: true });
		writeFileSync(path, JSON.stringify({ at: Date.now(), anilist } satisfies Entry));
	} catch {
		// Read-only storage only costs a refetch next time.
	}
}

async function graphql<T>(query: string, variables: Record<string, unknown>): Promise<T | null> {
	const res = await fetch(ENDPOINT, {
		method: 'POST',
		headers: { 'content-type': 'application/json', accept: 'application/json' },
		body: JSON.stringify({ query, variables }),
		signal: AbortSignal.timeout(9000)
	});
	if (!res.ok) return null;
	const body = (await res.json()) as { data?: T; errors?: { message: string }[] };
	if (body.errors?.length) return null;
	return body.data ?? null;
}

async function staffId(name: string): Promise<number | null> {
	const data = await graphql<{ Page: { staff: { id: number; name: { full: string } }[] } }>(
		`query($search:String){ Page(perPage:8){ staff(search:$search){ id name{ full } } } }`,
		{ search: name }
	);
	const rows = data?.Page?.staff ?? [];
	const wanted = name.trim().toLowerCase();
	const exact = rows.find((row) => (row.name?.full ?? '').trim().toLowerCase() === wanted);
	return (exact ?? rows[0])?.id ?? null;
}

async function mediaIds(staff: number): Promise<number[]> {
	const out: number[] = [];
	for (let page = 1; page <= MAX_PAGES; page++) {
		const data = await graphql<{
			Staff: { staffMedia: { pageInfo: { hasNextPage: boolean }; edges: { node: { id: number } }[] } };
		}>(
			`query($id:Int,$page:Int){
        Staff(id:$id){ staffMedia(type:ANIME, perPage:50, page:$page){ pageInfo{ hasNextPage } edges{ node{ id } } } }
      }`,
			{ id: staff, page }
		);
		const list = data?.Staff?.staffMedia;
		if (!list) break;
		for (const edge of list.edges ?? []) if (edge?.node?.id) out.push(edge.node.id);
		if (!list.pageInfo?.hasNextPage) break;
	}
	return [...new Set(out)];
}

async function resolveName(name: string): Promise<string[]> {
	const cached = read(name);
	if (cached) return cached.anilist.flatMap((id) => {
		const animeId = idMap().get(id);
		return animeId ? [animeId] : [];
	});
	const staff = await staffId(name);
	const ids = staff ? await mediaIds(staff) : [];
	write(name, ids);
	return ids.flatMap((id) => {
		const animeId = idMap().get(id);
		return animeId ? [animeId] : [];
	});
}

/**
 * Lowercased name → every catalogue title carrying that credit. Names that fail
 * to resolve are simply absent, so callers can fall back per name.
 */
export async function resolveStaffCredits(names: string[], budgetMs = 9000): Promise<Map<string, Set<string>>> {
	const unique = [...new Set(names.map((n) => n.trim()).filter(Boolean))];
	const out = new Map<string, Set<string>>();
	if (!unique.length) return out;
	const deadline = AbortSignal.timeout(budgetMs);
	try {
		const resolved = await Promise.all(
			unique.map(async (name) => {
				try {
					const ids = await Promise.race([
						resolveName(name),
						new Promise<string[]>((resolve, reject) => {
							deadline.addEventListener('abort', () => reject(new Error('credits budget exceeded')), {
								once: true
							});
						})
					]);
					return [name.toLowerCase(), ids] as const;
				} catch {
					return null;
				}
			})
		);
		for (const row of resolved) {
			if (!row) continue;
			const [name, ids] = row;
			if (ids.length) out.set(name, new Set(ids));
		}
	} catch {
		// Upstream unavailable: report nothing and let the snapshot answer.
	}
	return out;
}
