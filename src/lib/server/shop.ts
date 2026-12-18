/**
 * Shop storefront. The payload keeps the shape the client already reads
 * (`categories` / `seasons` / `nextChange`), but the stock itself is rows in the
 * store, written from the admin page. Nothing ships pre-shelved.
 */

import { db } from './db';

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

const CATEGORY_COPY: Record<ShopItem['type'], { name: string; description: string; badge: string }> = {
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
 * Stock is whatever an admin has put on the shelves, so a fresh install has an
 * empty storefront rather than a catalogue of somebody else's cosmetics.
 */
export function shopPayload(): ShopPayload {
	const items = db().shop ?? [];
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

export const shopItems = (): ShopItem[] => db().shop ?? [];

export const SLOT_OF: Record<ShopItem['type'], 'frame' | 'nameplate' | 'effect' | 'boost'> = {
	frame: 'frame',
	nameplate: 'nameplate',
	profile_effect: 'effect',
	boost: 'boost'
};

export const findItem = (id: string) => shopItems().find((i) => i.id === id);
