export interface ServerRow {
	id: string;
	label: string;
	hls?: string | null;
	provider?: string | null;
	[key: string]: unknown;
}

/** The site's slot names: the first source is HD-2, the second HD-1, then upward. */
export const SLOTS = ['HD-2', 'HD-1', ...Array.from({ length: 24 }, (_, index) => `HD-${index + 3}`)];

/**
 * A stable provider ladder. Sweeps answer in whichever order the hosts reply, so numbering
 * by arrival gave the same source a different name on two visits to one episode. Rows are
 * ordered by provider preference, and a hardsub row always sits after its provider's plain
 * encode instead of taking the best slot.
 */
export function sortServerRows<T extends ServerRow>(rows: T[], order: string[] = []): T[] {
        const rank = (row: T) => {
                const index = order.indexOf(String(row.provider ?? ''));
                return index === -1 ? order.length : index;
        };
        const hardsub = (row: T) => (/^h-?sub$/i.test(String(row.label ?? '')) ? 1 : 0);
        return [...rows].sort(
                (a, b) =>
                        rank(a) - rank(b) ||
                        hardsub(a) - hardsub(b) ||
                        String(a.label ?? '').localeCompare(String(b.label ?? ''))
        );
}

/**
 * Canonical names for one menu: subtitle sources take the first four slots, dubs take the
 * two after them. Providers hand back per-episode ids, so without this the same dub source
 * reads HD-5, HD-3 or HD-4 depending on which gaps the subtitle row left behind.
 */
export function numberServerRows<T extends ServerRow & { language?: string | null }>(
        rows: T[],
        /** The row these sources all belong to, when the payload does not say. */
        track?: 'sub' | 'dub',
        /** Providers, most reliable first; the ladder is numbered in this order. */
        order: string[] = []
): T[] {
        const ordered = order.length ? sortServerRows(rows, order) : rows;
        const trackOf = (row: T) => String(track ?? row.language ?? 'sub');
        const dubs = ordered.filter((row) => trackOf(row) === 'dub');
        const reserved = Math.max(2, dubs.length);
        const dubSlots = SLOTS.slice(4, 4 + reserved);
        const subPool = [...SLOTS.slice(0, 4), ...SLOTS.slice(4 + reserved)];
        let subIndex = 0;
        let dubIndex = 0;
        return ordered.map((row) => {
                const slot = trackOf(row) === 'dub' ? dubSlots[dubIndex++] : subPool[subIndex++];
                return slot ? { ...row, id: slot } : row;
        });
}

/** The first slot name the card is not already using. */
export const nextFreeSlot = (used: Set<string>): string | undefined =>
        SLOTS.find((name) => !used.has(name));

/**
 * What makes two rows the same source. The stream URL alone cannot: it is signed, so the
 * same source comes back with a fresh signature on every sweep. The provider and the
 * embed's own name survive the signature, so those two identify the source.
 */
/** A row the player can open: our playlist, or the provider's own player page. */
export const playable = (row: ServerRow | null | undefined): boolean =>
	Boolean(row?.hls || (row as { embed?: { url?: string } } | undefined)?.embed?.url);

const identity = (row: ServerRow): string =>
	row.provider && row.label ? `${row.provider}|${row.label}` : String(row.hls ?? '');

/**
 * Add the servers a later sweep found to the menu already on screen.
 *
 * The source that is playing keeps its slot name and its place, because the player holds
 * the selection by id; new rows take the first free slot, so a button never points at a
 * source the viewer is not already watching.
 */
export function mergeServers<T extends ServerRow>(
	existing: T[],
	incoming: T[],
	/** Slots another row on the same card already uses. */
	reserved: Iterable<string> = []
): T[] {
	const out = [...existing];
	const seen = new Set(out.map(identity));
	const ids = new Set([...out.map((row) => row.id), ...reserved]);
	const labels = new Set([...out.map((row) => row.label), ...reserved]);
	for (const row of incoming) {
		// An embed row has no playlist of ours; it is still a source the viewer can pick.
		if (!playable(row) || seen.has(identity(row))) continue;
		// An answer that already carries a canonical name keeps it: the resolve endpoint
		// numbers every menu by provider order, and renaming those rows here is what made a
		// chip mean one source on load and another after a click.
		const slot =
			/^HD-\d+$/i.test(row.id) && !ids.has(row.id) && !labels.has(row.id)
				? row.id
				: SLOTS.find((name) => !ids.has(name) && !labels.has(name));
		if (!slot) break;
		const label = row.label && !labels.has(row.label) ? row.label : slot;
		seen.add(identity(row));
		ids.add(slot);
		labels.add(label);
		out.push({ ...row, id: slot, label });
	}
	return out;
}
