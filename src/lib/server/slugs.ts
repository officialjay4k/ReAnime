/**
 * URL identity. Upstream ids are `<base>-<6 char base36>`; our first mirror pass
 * generated its own suffixes, so `data/slug-aliases.json` maps those legacy ids
 * onto the ids the original site serves today. Nothing else is addressable:
 * upstream answers `/anime/<unknown>` with its 404 panel.
 */
import slugAliases from '../../../data/slug-aliases.json';
import { searchCatalog } from '$lib/server/search-catalog';

const alias = slugAliases as Record<string, string>;
let ids: Map<string, string> | null = null;

/** lowercased id → id, because upstream compares the route param case-insensitively. */
function known(): Map<string, string> {
	if (!ids) ids = new Map(searchCatalog().anime.map((a) => [a.anime_id.toLowerCase(), a.anime_id]));
	return ids;
}

/** Canonical id for a route param, or `null` when the site does not serve it. */
export function canonicalSlug(slug: string): string | null {
	const all = known();
	const lower = slug.toLowerCase();
	const exact = all.get(lower);
	if (exact) return exact;
	const mapped = alias[lower];
	if (mapped) return all.get(mapped.toLowerCase()) ?? null;
	return null;
}
