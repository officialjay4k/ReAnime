/**
 * The streaming backend behind www.4kun.top.
 *
 * That deployment answers `/functions/v1/anivexa/watch/<provider>/<anilist id>/<sub|dub>/<provider>-<ep>`
 * with the provider's servers already resolved: each entry carries the master
 * playlist URL, the key its manifest is obfuscated with, and the subtitle tracks.
 * The route needs no credential — it answers a bare GET — so nothing here reads a
 * secret; `V1_EDGE_URL` exists so a self-hosted copy can stand in for this one.
 *
 * The payload is the same shape the local resolver produces, which is why the
 * caller can hand `streams` straight to `toSource()` and get a signed relay URL
 * back: the FlixCloud manifests are the same base64 the relay already decodes.
 */

const DEFAULT_EDGE =
        'https://xddljjtxbssmyyzvhxcm.supabase.co/functions/v1/anivexa';

const EDGE = (process.env.V1_EDGE_URL?.trim() || DEFAULT_EDGE).replace(/\/+$/, '');

/** A provider that has not answered inside this window is not worth the first frame. */
const TIMEOUT_MS = Number(process.env.V1_EDGE_TIMEOUT_MS ?? 3_500);

/** The order the v1 player tries them in, fastest first. */
export const V1_PROVIDERS: string[] = (
        process.env.V1_EDGE_PROVIDERS?.trim() || 'reanime,anizone,kaa,anikoto,pahenime'
)
        .split(',')
        .map((name) => name.trim())
        .filter(Boolean);

export interface V1Answer {
        anime?: string;
        slug?: string;
        ep?: number;
        audio?: string;
        server?: string;
        stream_url?: string;
        streams?: any[];
        subtitles?: any[];
}

export const v1EdgeBase = (): string => EDGE;

async function getJson<T>(path: string, timeout = TIMEOUT_MS): Promise<T | null> {
        try {
                const res = await fetch(`${EDGE}${path}`, {
                        headers: { accept: 'application/json' },
                        signal: AbortSignal.timeout(timeout)
                });
                if (!res.ok) return null;
                return (await res.json()) as T;
        } catch {
                // A dead sibling is a missing answer, not an error the player should see.
                return null;
        }
}

/** One provider's servers for one episode. */
export function v1Watch(
        provider: string,
        anilistId: string | number,
        audio: 'sub' | 'dub',
        episode: string | number,
        timeout = TIMEOUT_MS
): Promise<V1Answer | null> {
        const id = String(anilistId ?? '').trim();
        const ep = String(episode ?? '').trim();
        if (!/^\d+$/.test(id) || !ep) return Promise.resolve(null);
        return getJson<V1Answer>(
                `/watch/${encodeURIComponent(provider)}/${id}/${audio}/${encodeURIComponent(provider)}-${encodeURIComponent(ep)}`,
                timeout
        );
}

/** Every provider that has answered for this episode, in `V1_PROVIDERS` order. */
export async function v1WatchAll(
        anilistId: string | number,
        audio: 'sub' | 'dub',
        episode: string | number,
        providers: string[] = V1_PROVIDERS,
        timeout = TIMEOUT_MS
): Promise<{ provider: string; answer: V1Answer }[]> {
        const answers = await Promise.all(
                providers.map(async (provider) => ({
                        provider,
                        answer: await v1Watch(provider, anilistId, audio, episode, timeout)
                }))
        );
        return answers.filter(
                (row): row is { provider: string; answer: V1Answer } =>
                        Boolean(row.answer && (row.answer.streams?.length || row.answer.stream_url))
        );
}

/** The title's subtitle tracks, for a player that started without them. */
export function v1Subtitles(
        provider: string,
        slug: string,
        timeout = TIMEOUT_MS
): Promise<{ subtitles?: any[] } | null> {
        if (!slug) return Promise.resolve(null);
        return getJson<{ subtitles?: any[] }>(
                `/subtitles/${encodeURIComponent(provider)}/${encodeURIComponent(slug)}`,
                timeout
        );
}
