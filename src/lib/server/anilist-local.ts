/**
 * AniList answers for titles this deployment already holds.
 *
 * AniList blocks the Worker egress that the resolver runs on ("You have been
 * manually blocked"), and the resolver cannot pick a provider without the
 * title's metadata. The mirrored detail snapshot carries the same fields, so the
 * proxy answers those queries locally and only reaches AniList for the rest.
 */
import { loadSnapshot } from './data-blobs';

interface Detail {
        anime?: {
                anilist_id?: number | null;
                mal_id?: number | null;
                episodes?: number | null;
                status?: string | null;
                format?: string | null;
                season_year?: number | null;
                start_date?: { year?: number | null } | null;
                genres?: string[] | null;
                title?: { english?: string; romaji?: string; native?: string } | null;
                synonyms?: string[] | null;
        };
}

const STATUS: Record<string, string> = {
        releasing: 'RELEASING',
        finished: 'FINISHED',
        'not yet aired': 'NOT_YET_RELEASED',
        'not yet released': 'NOT_YET_RELEASED',
        cancelled: 'CANCELLED',
        canceled: 'CANCELLED',
        hiatus: 'HIATUS'
};

let index: Map<number, NonNullable<Detail['anime']>> | null = null;

function byAniListId(id: number) {
        if (!index) {
                index = new Map();
                try {
                        const snapshot = loadSnapshot<Record<string, Detail>>('anime-detail.json.gz');
                        for (const entry of Object.values(snapshot)) {
                                const anime = entry?.anime;
                                const key = Number(anime?.anilist_id);
                                if (anime && Number.isFinite(key) && !index.has(key)) index.set(key, anime);
                        }
                } catch (err) {
                        console.error('[anilist] local snapshot unavailable:', (err as Error).message);
                        return null;
                }
        }
        return index.get(id) ?? null;
}

const media = (anime: NonNullable<Detail['anime']>) => ({
        id: anime.anilist_id ?? null,
        idMal: anime.mal_id ?? null,
        title: {
                english: anime.title?.english ?? null,
                romaji: anime.title?.romaji ?? null,
                native: anime.title?.native ?? null
        },
        status: STATUS[String(anime.status ?? '').toLowerCase()] ?? 'RELEASING',
        format: (anime.format ?? 'TV').toUpperCase().replace(/[^A-Z_]/g, '_'),
        episodes: anime.episodes ?? null,
        seasonYear: anime.season_year ?? null,
        startDate: { year: anime.start_date?.year ?? null },
        genres: anime.genres ?? [],
        synonyms: anime.synonyms ?? [],
        nextAiringEpisode: null
});

/** AniList-shaped answer for a resolver query, or null when the title is unknown. */
export function localAniList(body: string): string | null {
        let payload: { variables?: { id?: unknown } };
        try {
                payload = JSON.parse(body);
        } catch {
                return null;
        }
        const id = Number(payload?.variables?.id);
        if (!Number.isFinite(id)) return null;
        const anime = byAniListId(id);
        return anime ? JSON.stringify({ data: { Media: media(anime) } }) : null;
}
