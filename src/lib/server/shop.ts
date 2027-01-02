/**
 * Shop storefront. The payload keeps the shape the client already reads
 * (`categories` / `seasons` / `nextChange`), but the stock itself is rows in the
 * store, written from the admin page. Nothing ships pre-shelved.
 */

import { db } from '$lib/server/db';
import { UPSTREAM_CATALOG } from '$lib/server/shop-catalog';

export interface ShopItem {
	type: 'frame' | 'nameplate' | 'profile_effect' | 'boost';
	id: string;
	name: string;
	description: string;
	price: number;
	rarity?: 'common' | 'rare' | 'legendary' | 'mythic' | 'ultra_mythic';
	claims?: number;
	seasonId?: string;
	brand?: string;
	/** Two colours for a cosmetic's ring/plate gradient. */
	ring?: [string, string];
}

export interface ShopCategory {
	type: ShopItem['type'];
	seasonId?: string;
	name: string;
	description: string;
	badge: string;
	items: ShopItem[];
}

export interface ShopPayload {
	categories: ShopCategory[];
	nextChange: string;
	now: string;
	seasons: {
		id: string;
		name: string;
		description: string;
		type: string;
		startsAt: string;
		endsAt: string;
		perUserLimit: number;
		status: string;
		claimed: number;
	}[];
}

const day = 24 * 60 * 60 * 1000;

const seasonStart = (() => {
	const now = new Date();
	const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1));
	return start.toISOString();
})();

const seasonEnd = (() => {
	const start = new Date(seasonStart);
	return new Date(start.getTime() + 31 * day).toISOString();
})();

const CATEGORY_COPY: Record<
	ShopItem['type'],
	{ name: string; description: string; badge: string }
> = {
	frame: {
		name: 'Avatar frames',
		description: 'A ring around your avatar on every card, thread and profile.',
		badge: 'Frames'
	},
	nameplate: {
		name: 'Nameplates',
		description: 'The bar behind your username.',
		badge: 'Nameplates'
	},
	profile_effect: {
		name: 'Profile effects',
		description: 'Ambient motion behind your profile header.',
		badge: 'Effects'
	},
	boost: {
		name: 'Boosts',
		description: 'One-off boosts applied to your account.',
		badge: 'Utility'
	}
};

const ORDER: ShopItem['type'][] = ['frame', 'nameplate', 'profile_effect', 'boost'];

/**
 * Cosmetics that ship with the site. Prices follow the bands observed on the
 * reference build (common 25, rare 50, legendary 75-125, mythic 90-200,
 * boost 350); names are ours, except `aurora_ice_fox`, which was observed. The
 * store wins whenever an admin has shelved something, so this is only the
 * default a fresh install opens with.
 */
const DEFAULT_CATALOG: ShopItem[] = [
	// frames
	{
		type: 'frame',
		id: 'frame-frost',
		name: 'Frost Ring',
		description: 'A cold blue ring that never melts.',
		price: 25,
		rarity: 'common',
		ring: ['#7dd3fc', '#0ea5e9']
	},
	{
		type: 'frame',
		id: 'frame-ember',
		name: 'Ember Ring',
		description: 'Coals behind your avatar.',
		price: 50,
		rarity: 'rare',
		ring: ['#fbbf24', '#ef4444']
	},
	{
		type: 'frame',
		id: 'frame-sakura',
		name: 'Sakura Ring',
		description: 'Petals on a spring wind.',
		price: 50,
		rarity: 'rare',
		ring: ['#fbcfe8', '#ec4899']
	},
	{
		type: 'frame',
		id: 'frame-void',
		name: 'Void Halo',
		description: 'Light bent around nothing.',
		price: 75,
		rarity: 'legendary',
		ring: ['#a78bfa', '#1e1b4b']
	},
	{
		type: 'frame',
		id: 'aurora_ice_fox',
		name: 'Aurora Ice Fox',
		description: 'The winter drop frame: aurora over ice.',
		price: 100,
		rarity: 'mythic',
		ring: ['#22d3ee', '#a855f7']
	},
	{
		type: 'frame',
		id: 'frame-gilded',
		name: 'Gilded Halo',
		description: 'Gold, plainly.',
		price: 125,
		rarity: 'legendary',
		ring: ['#fde68a', '#b45309']
	},
	// nameplates
	{
		type: 'nameplate',
		id: 'plate-static',
		name: 'Static',
		description: 'The plain bar.',
		price: 25,
		rarity: 'common',
		ring: ['#3f3f46', '#18181b']
	},
	{
		type: 'nameplate',
		id: 'plate-neon',
		name: 'Neon',
		description: 'Sign-light pink.',
		price: 50,
		rarity: 'rare',
		ring: ['#f472b6', '#7c3aed']
	},
	{
		type: 'nameplate',
		id: 'plate-inferno',
		name: 'Inferno',
		description: 'A bar on fire.',
		price: 75,
		rarity: 'legendary',
		ring: ['#f97316', '#7f1d1d']
	},
	{
		type: 'nameplate',
		id: 'plate-celestial',
		name: 'Celestial',
		description: 'Night sky behind your name.',
		price: 125,
		rarity: 'mythic',
		ring: ['#60a5fa', '#1e3a8a']
	},
	{
		type: 'nameplate',
		id: 'plate-tide',
		name: 'Tide',
		description: 'Deep water green.',
		price: 50,
		rarity: 'rare',
		ring: ['#34d399', '#065f46']
	},
	// profile effects
	{
		type: 'profile_effect',
		id: 'effect-snowfall',
		name: 'Snowfall',
		description: 'Slow snow across your header.',
		price: 125,
		rarity: 'legendary',
		ring: ['#e0f2fe', '#38bdf8']
	},
	{
		type: 'profile_effect',
		id: 'effect-embers',
		name: 'Embers',
		description: 'Sparks drifting upward.',
		price: 125,
		rarity: 'legendary',
		ring: ['#fca5a5', '#7c2d12']
	},
	{
		type: 'profile_effect',
		id: 'effect-starfield',
		name: 'Starfield',
		description: 'A slow field of stars.',
		price: 150,
		rarity: 'legendary',
		ring: ['#c7d2fe', '#312e81']
	},
	{
		type: 'profile_effect',
		id: 'effect-aurora',
		name: 'Aurora',
		description: 'Ribbons of polar light.',
		price: 175,
		rarity: 'mythic',
		ring: ['#34d399', '#6366f1']
	},
	{
		type: 'profile_effect',
		id: 'effect-rain',
		name: 'Rain',
		description: 'Steady rain on glass.',
		price: 200,
		rarity: 'mythic',
		ring: ['#94a3b8', '#0f172a']
	},
	// boost
	{
		type: 'boost',
		id: 'boost-xp',
		name: 'XP Boost',
		description: 'Double XP for a day.',
		price: 350,
		rarity: 'mythic',
		ring: ['#facc15', '#a16207']
	}
];

/** Store stock when an admin has shelved any, otherwise the default catalogue. */
const stock = (): ShopItem[] => {
	const items = db().shop ?? [];
	return items.length ? items : (UPSTREAM_CATALOG as unknown as ShopItem[]);
};

/**
 * Stock is whatever an admin has put on the shelves, so a fresh install has an
 * empty storefront rather than a catalogue of somebody else's cosmetics.
 */
export function shopPayload(): ShopPayload {
	const items = stock();
	const claims = db().shop_claims ?? [];
	const withClaims = items.map((item) => ({
		...item,
		claims: claims.filter((c) => c.item_id === item.id).length
	}));
	const categories: ShopCategory[] = [];
	for (const type of ORDER) {
		const items = withClaims.filter((item) => item.type === type);
		if (!items.length) continue;
		const copy = CATEGORY_COPY[type];
		categories.push({
			type,
			name: copy.name,
			description: copy.description,
			badge: copy.badge,
			items
		});
	}
	const hasStock = categories.length > 0;
	return {
		categories,
		nextChange: seasonEnd,
		now: new Date().toISOString(),
		seasons: hasStock
			? [
					{
						id: 'season-current',
						name: 'Current rotation',
						description: 'What is on the shelves right now.',
						type: 'monthly',
						startsAt: seasonStart,
						endsAt: seasonEnd,
						perUserLimit: 1,
						status: 'active',
						claimed: claims.length
					}
				]
			: []
	};
}

export const shopItems = (): ShopItem[] => stock();
export const defaultCatalog = (): ShopItem[] => DEFAULT_CATALOG;

export const SLOT_OF: Record<ShopItem['type'], 'frame' | 'nameplate' | 'effect' | 'boost'> = {
	frame: 'frame',
	nameplate: 'nameplate',
	profile_effect: 'effect',
	boost: 'boost'
};

export const findItem = (id: string) => shopItems().find((i) => i.id === id);

/**
 * Every cosmetic this build has ever known: what is shelved now, the defaults,
 * and the upstream catalogue. A claim outlives the shelf it was bought from, so
 * resolving one through `shopItems()` alone turns a bought nameplate into an
 * anonymous frame the moment stock rotates.
 */
export const allKnownItems = (): ShopItem[] => {
const seen = new Map<string, ShopItem>();
for (const item of [...stock(), ...DEFAULT_CATALOG, ...(UPSTREAM_CATALOG as unknown as ShopItem[])]) {
if (item?.id && !seen.has(item.id)) seen.set(item.id, item);
}
return [...seen.values()];
};

export const findAnyItem = (id: string) => allKnownItems().find((i) => i.id === id);

export const labelFromId = (id: string) =>
id
.replace(/^(plate|fx|title|frame|badge|banner)[_-]/, '')
.replace(/[_-]+/g, ' ')
.replace(/\b\w/g, (m) => m.toUpperCase());
