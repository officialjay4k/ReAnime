import { loadSnapshot } from '$lib/server/data-blobs';

/**
 * AniList tag rows by AniList id, for the catalogue rows that were described
 * from their own fields rather than a captured payload. The reference's detail
 * payload always carries `tags`, so its Tags section never depends on which row
 * a title came from; this makes ours behave the same way.
 */
let index: Record<string, any[]> | null = null;

export function tagsFor(anilistId: unknown): any[] {
        const id = String(anilistId ?? '');
        if (!id || id === '0') return [];
        index ??= loadSnapshot<Record<string, any[]>>('tags.json.gz');
        return index[id] ?? [];
}
