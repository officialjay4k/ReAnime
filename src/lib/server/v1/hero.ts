/**
 * The carousel's own pull.
 *
 * www.4kun.top serves its front page hero from `/api/anilist?op=homeHero`: one
 * AniList Page of the season's most-watched titles, each with a banner, a synopsis
 * and a trailer. That list is the one the v1 site shows, so this module asks for it
 * and keeps its order — the carousel is the v1 carousel, not a re-sort of it.
 *
 * The rows come back as AniList media, but the page needs catalogue rows: a slide
 * that cannot link to `/anime/<slug>` is a dead end, and the catalogue is what
 * carries the slug, the clearart and the stored banner. So the ids are joined
 * against the catalogue and anything without a match is dropped rather than shown
 * as a card that 404s.
 */

import { cardShape } from '$lib/server/api';
import { catalog } from '$lib/server/store';

const DEFAULT_ANILIST = 'https://www.4kun.top/api/anilist';

const ANILIST = (process.env.V1_ANILIST_URL?.trim() || DEFAULT_ANILIST).replace(/\/+$/, '');

/** The reference caches this pull for two minutes; a minute more costs nothing here. */
const TTL_MS = 5 * 60_000;
const TIMEOUT_MS = Number(process.env.V1_ANILIST_TIMEOUT_MS ?? 2_500);

let memo: { at: number; ids: number[] } | null = null;

/** AniList ids in the v1 carousel's order, or an empty list when it does not answer. */
export async function v1HeroOrder(): Promise<number[]> {
        if (memo && Date.now() - memo.at < TTL_MS) return memo.ids;
        try {
                const res = await fetch(`${ANILIST}?op=homeHero`, {
                        headers: { accept: 'application/json' },
                        signal: AbortSignal.timeout(TIMEOUT_MS)
                });
                if (!res.ok) return memo?.ids ?? [];
                const body: any = await res.json();
                const media: any[] = Array.isArray(body?.data?.Page?.media) ? body.data.Page.media : [];
                const ids = media
                        .map((row) => Number(row?.id))
                        .filter((id) => Number.isFinite(id) && id > 0);
                memo = { at: Date.now(), ids };
                return ids;
        } catch {
                // A dead pull is not a dead page: the caller falls back to its own rail.
                return memo?.ids ?? [];
        }
}

/** The catalogue rows for these ids, in the pull's order. */
export function catalogueSlides(order: number[], size = 12): any[] {
        const byAnilist = new Map<string, any>();
        for (const row of catalog().anime)
byAnilist.set(String(row.anilist_id), { ...cardShape(row), trailer: (row as any).trailer });
        const out: any[] = [];
        for (const id of order) {
                const row = byAnilist.get(String(id));
                if (row) out.push(row);
                if (out.length >= size) break;
        }
        return out;
}

/**
 * The carousel's slides in the v1 order, topped up from `fill` (the page's own
 * trending rail) so a short pull or an uncatalogued title never shrinks it.
 */
export function heroFromOrder(order: number[], fill: any[], size = 12): any[] {
        const byAnilist = new Map<string, any>();
        for (const row of fill) {
                const id = String(row?.anilist_id ?? '');
                if (id) byAnilist.set(id, row);
        }
        const picked: any[] = [];
        const seen = new Set<string>();
        for (const id of order) {
                const row = byAnilist.get(String(id));
                if (!row || seen.has(String(row.anime_id))) continue;
                seen.add(String(row.anime_id));
                picked.push(row);
                if (picked.length >= size) break;
        }
        for (const row of fill) {
                if (picked.length >= size) break;
                if (seen.has(String(row.anime_id))) continue;
                seen.add(String(row.anime_id));
                picked.push(row);
        }
        return picked;
}

/** What `/home` renders: v1's order over the whole catalogue, topped up by trending. */
export async function v1HeroSlides(fill: any[], size = 12): Promise<any[]> {
        const order = await v1HeroOrder();
        if (!order.length) return [];
        const pool = [...catalogueSlides(order, size), ...(fill ?? [])];
        return heroFromOrder(order, pool, size);
}
