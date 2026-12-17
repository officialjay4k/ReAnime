import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

/**
 * Mirrored `__data.json` node of every anime detail page, captured by
 * `scripts/scrape_anime_detail.py`. Each entry is the exact payload upstream
 * server-renders: `{anime, resume, discussions, seo}`.
 */
type Detail = { anime: any; resume: any; discussions: any; seo: any };

let store: Record<string, Detail> | null = null;
let aliases: Record<string, string> | null = null;
let related: Record<string, any> | null = null;

function load(): Record<string, Detail> {
	if (!store) {
		const raw = gunzipSync(readFileSync('data/anime-detail.json.gz'));
		store = JSON.parse(raw.toString('utf8')) as Record<string, Detail>;
	}
	return store;
}

function aliasMap(): Record<string, string> {
	if (!aliases) {
		aliases = JSON.parse(readFileSync('data/slug-aliases.json', 'utf8')) as Record<string, string>;
	}
	return aliases;
}

export function detailFor(id: string): Detail | null {
	const rows = load();
	return rows[id] ?? rows[aliasMap()[id]] ?? null;
}

export function detailIds(): string[] {
	return Object.keys(load());
}

/** Flat anime object, the shape `GET /api/v1/anime/<id>` returns upstream. */
export function animeFor(id: string): any | null {
	return detailFor(id)?.anime ?? null;
}

/** Cast + recommendations payloads, fetched lazily by the detail tabs. */
export function relatedFor(id: string): { characters: any; recommendations: any } | null {
	if (!related) {
		const raw = gunzipSync(readFileSync('data/anime-related.json.gz'));
		related = JSON.parse(raw.toString('utf8'));
	}
	return related![id] ?? related![aliasMap()[id]] ?? null;
}
