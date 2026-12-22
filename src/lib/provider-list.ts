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

/** The card's slot ladder, in the order it reads before any provider has answered. */
export const SLOT_LADDER: readonly string[] = [
        'HD-2',
        'HD-1',
        'HD-3',
        'HD-4',
        'HD-5',
        'HD-6',
        'HD-7',
        'HD-8'
];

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
 * The slot ladder is the baseline, so a row never falls from eight buttons to none while a
 * sweep is in flight: a resolved row takes its own slot's place and any extra provider is
 * appended in the order it answered. Only a dub row for an episode with no dub is empty.
 */
export function providerOptions(
        ladder: readonly string[],
        resolved: ProviderChoice[],
        { dub, dubAvailable }: { dub: boolean; dubAvailable: boolean }
): ProviderChoice[] {
        if (dub && !dubAvailable) return [];
        const byLabel = new Map(resolved.map((choice) => [choice.label.toUpperCase(), choice]));
        const out: ProviderChoice[] = ladder.map(
                (slot) =>
                        byLabel.get(slot) ?? ({ id: slot, label: slot, provider: '', lang: '' } as ProviderChoice)
        );
        for (const choice of resolved) {
                if (ladder.some((slot) => slot === choice.label.toUpperCase())) continue;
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
