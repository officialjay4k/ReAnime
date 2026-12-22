import { mergeServers, type ServerRow } from './server-menu';

export interface ProviderChoice {
        id: string;
        label: string;
        provider: string;
        lang?: string;
}

export interface ProviderEntry<T extends ServerRow = ServerRow> {
        key: string;
        servers: T[];
}

/**
 * Publish a provider answer without letting the menu shrink.
 *
 * Providers answer at different speeds, so a later sweep often carries fewer rows than the
 * one before it. Replacing the list with that shorter answer is the flicker a viewer sees as
 * eight buttons, then none, then three. An answer may only add buttons; the entry keeps its
 * order and its slot names, and an empty answer changes nothing.
 */
export function publishRows<T extends ServerRow>(
        entries: ProviderEntry<T>[],
        key: string,
        incoming: T[]
): ProviderEntry<T>[] {
        if (!incoming.length) return entries;
        const current = entries.find((entry) => entry.key === key);
        const servers = mergeServers(current?.servers ?? [], incoming);
        if (current) {
                if (servers.length === current.servers.length) return entries;
                return entries.map((entry) => (entry.key === key ? { ...entry, servers } : entry));
        }
        return [...entries, { key, servers }];
}

/**
 * The buttons one audio row shows.
 *
 * Only sources a provider actually named: the card draws a button per source, so an invented
 * slot would be a button for a stream that may not exist, and two rows of invented slots read
 * as the same buttons twice. A dub row stays empty when the episode has no dub.
 */
export function providerOptions(
        resolved: ProviderChoice[],
        { dub, dubAvailable }: { dub: boolean; dubAvailable: boolean }
): ProviderChoice[] {
        if (dub && !dubAvailable) return [];
        const seen = new Set<string>();
        const out: ProviderChoice[] = [];
        for (const choice of resolved) {
                const key = `${choice.label.toUpperCase()}|${choice.provider.toLowerCase()}`;
                if (seen.has(key)) continue;
                seen.add(key);
                out.push(choice);
        }
        return out;
}

/**
 * Whether a dub exists for this episode.
 *
 * Any one of the signals is enough. The episode's own badge is proof on its own, and the
 * series count is the very number the badge is printed from, so a row that read "no dub"
 * underneath a dub badge was contradicting the card above it. The catalogue's series flags
 * go stale and a provider sweep can still be in flight, so neither may veto a dub.
 */
export function dubIsAvailable({
        epDub,
        dubEpisodes,
        providerDubs,
        seriesDubs
}: {
        epDub: boolean;
        dubEpisodes: number;
        providerDubs: number | null;
        seriesDubs: number;
}): boolean {
        return epDub || dubEpisodes > 0 || (providerDubs ?? 0) > 0 || seriesDubs > 0;
}

/**
 * Drop rows that only repeat a playlist already on the card.
 *
 * The sweep stores one answer under both audio keys when a provider serves a single encode,
 * so the card could show two identical rows — same slot, same provider, same playlist — and
 * the dub row looked like a dub it never was. A row repeating another track's playlist is
 * not that track's source: it is the same source twice, and the real dub still has to be
 * looked for.
 */
/**
 * The playlist behind a row, without the signature a host hangs on it.
 *
 * The same file comes back with a fresh token on every ask, so two buttons for it would look
 * like two sources. Our own proxy carries the real address in `u`, so the key follows it in.
 */
export function playlistKey(url: string): string {
        if (!url) return '';
        const proxied = url.match(/[?&]u=([^&]+)/);
        if (proxied) {
                // The proxy carries base64url without padding; `atob` wants base64 with it.
                const raw = decodeURIComponent(proxied[1]).replace(/-/g, '+').replace(/_/g, '/');
                const padded = raw + '='.repeat((4 - (raw.length % 4)) % 4);
                try {
                        const decoded = atob(padded);
                        if (decoded) return playlistKey(decoded);
                } catch {
                        return url;
                }
        }
        const cut = url.search(/[?#]/);
        return cut === -1 ? url : url.slice(0, cut);
}

/**
 * One entry per provider, with its dub kept beside it.
 *
 * A provider that carries both tracks answers twice, and a flat list then reads as the same
 * provider twice: Vidstream-2, VidPlay, Vidstream-2, VidPlay. The document names the provider
 * once and keeps the whole dub row on that entry, so nothing in it repeats, the card can still
 * draw a chip on both rows, and the dub keeps its own subtitles and markers.
 */
export function mergeTracks<T extends { hls?: string; language?: string; label?: string; provider?: string; dub?: T }>(
        rows: T[]
): T[] {
        const out: T[] = [];
        const index = new Map<string, T>();
        for (const row of rows) {
                const key = `${row.provider ?? ''}|${row.label ?? ''}`;
                const base = index.get(key);
                const track = row.language ?? 'sub';
                if (!base) {
                        const copy = { ...row } as T;
                        index.set(key, copy);
                        out.push(copy);
                        continue;
                }
                if (track === 'dub') {
                        if (!base.dub) base.dub = row;
                        continue;
                }
                // The dub arrived first: it stays beside the sub that just landed.
                if (!base.dub) base.dub = { ...base };
                Object.assign(base, { ...row, dub: base.dub });
        }
        return out;
}

/** The rows a card draws: every entry, plus the dub row each entry carries. */
export function expandTracks<T extends { language?: string; dub?: T }>(rows: T[]): T[] {
        const out: T[] = [];
        for (const row of rows) {
                out.push(row);
                if (row.dub && (row.language ?? 'sub') !== 'dub') out.push({ ...row.dub, language: 'dub' } as T);
        }
        return out;
}

export function dedupeTracks<T extends { hls?: string; language?: string }>(rows: T[]): T[] {
        const owner = new Map<string, string>();
        const out: T[] = [];
        for (const row of rows) {
                const url = playlistKey(String(row.hls ?? ''));
                if (!url) {
                        out.push(row);
                        continue;
                }
                const track = String(row.language ?? 'sub');
                const seen = owner.get(url);
                if (seen !== undefined) continue;
                owner.set(url, track);
                out.push(row);
        }
        return out;
}
