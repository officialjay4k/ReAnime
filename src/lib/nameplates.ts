/** The nameplate catalogue as the reference draws it: a colour, a band that
 *  decides how many shine waves pass over the name, and whether the plate has
 *  its own particle layer. `band` is what the reference's `rn-molten` /
 *  `rn-drift` classes key off; the tier only picks a band when no plate is on. */
export type NameplateBand = 'plain' | 'molten' | 'drift';

export interface Nameplate {
	id: string;
	name: string;
	color: string;
	band: NameplateBand;
	fx: boolean;
}

export const NAMEPLATES: Nameplate[] = [
	{ id: 'carbon', name: 'Carbon', color: '#cbd5e1', band: 'plain', fx: false },
	{ id: 'dusk', name: 'Dusk', color: '#e879f9', band: 'plain', fx: false },
	{ id: 'washi', name: 'Washi', color: '#f3dfb8', band: 'plain', fx: false },
	{ id: 'sakura', name: 'Sakura Drift', color: '#f472b6', band: 'plain', fx: true },
	{ id: 'rainline', name: 'Rainline', color: '#22d3ee', band: 'plain', fx: true },
	{ id: 'tidal', name: 'Tidal', color: '#2dd4bf', band: 'plain', fx: true },
	{ id: 'ember', name: 'Ember', color: '#f97316', band: 'molten', fx: true },
	{ id: 'circuit', name: 'Circuit', color: '#34d399', band: 'plain', fx: true },
	{ id: 'moonlit', name: 'Moonlit', color: '#c7d2fe', band: 'plain', fx: true },
	{ id: 'aurora', name: 'Aurora', color: '#6ee7b7', band: 'drift', fx: true },
	{ id: 'crimson', name: 'Crimson Slash', color: '#ef4444', band: 'molten', fx: false },
	{ id: 'selenite', name: 'Selenite', color: '#fb7185', band: 'molten', fx: true },
	{ id: 'matcha', name: 'Matcha', color: '#bef264', band: 'plain', fx: false },
	{ id: 'peach', name: 'Peach', color: '#fb9a8a', band: 'plain', fx: false },
	{ id: 'firefly', name: 'Firefly', color: '#d9f99d', band: 'plain', fx: true },
	{ id: 'snowfall', name: 'First Snow', color: '#93c5fd', band: 'plain', fx: true },
	{ id: 'momiji', name: 'Momiji', color: '#f97316', band: 'plain', fx: true },
	{ id: 'bubblegum', name: 'Bubblegum', color: '#f9a8d4', band: 'plain', fx: true },
	{ id: 'matsuri', name: 'Matsuri', color: '#fbbf24', band: 'plain', fx: true },
	{ id: 'seraph', name: 'Heavenly', color: '#fde68a', band: 'plain', fx: true },
	{ id: 'starfall', name: 'Starfall', color: '#7dd3fc', band: 'plain', fx: true },
	{ id: 'royal', name: 'Royal', color: '#fbbf24', band: 'molten', fx: true },
	{ id: 'raijin', name: 'Raijin', color: '#c4b5fd', band: 'molten', fx: true },
	{ id: 'nebula', name: 'Nebula', color: '#c084fc', band: 'drift', fx: true },
	{ id: 'kochou', name: 'Kochou', color: '#c084fc', band: 'plain', fx: true },
	{ id: 'fallen', name: 'Fallen Angel', color: '#a78bfa', band: 'plain', fx: true }
];

const BY_ID = new Map(NAMEPLATES.map((p) => [p.id, p]));

export const nameplate = (id?: string | null): Nameplate | undefined =>
	(id ? BY_ID.get(id) : undefined) ?? undefined;

/** The tier ids whose inferred band is `molten` (two waves) when no plate is on. */
export const MOLTEN_TIERS = ['gold', 'platinum', 'emerald', 'ruby', 'diamond'] as const;

export type Band = NameplateBand;

/** Which shine band a member gets: a worn plate decides, otherwise the tier does. */
export const bandFor = (tierId: string, plateId?: string | null): Band => {
	const plate = nameplate(plateId);
	if (plate) return plate.band;
	if (tierId === 'radiant') return 'drift';
	return (MOLTEN_TIERS as readonly string[]).includes(tierId) ? 'molten' : 'plain';
};

/** How many shine waves cross the name. The eternal plate draws none. */
export const waveCount = (band: Band, eternal: boolean): number =>
	eternal ? 0 : band === 'drift' ? 3 : band === 'molten' ? 2 : 1;

/** The reference's name hash: 32-bit, 31-multiplier. */
export const hashName = (value: string): number => {
	let hash = 0;
	for (const ch of String(value)) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
	return hash;
};

/** A stable negative phase so neighbouring names never shine in lockstep. */
export const platePhase = (value: string, eternal = false): string =>
	`-${eternal ? 0 : (hashName(value) % 160) * 25}ms`;
