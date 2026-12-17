/**
 * Shop catalogue, captured verbatim from `GET https://ch.4kun.top/api/v1/shop`
 * (see docs/reanime-notes/ENDPOINTS.md). Shapes and copy are the upstream ones.
 */
import catalogue from '../../../data/shop.json';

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

export const SHOP = catalogue as unknown as ShopPayload;

export const SHOP_ITEMS: ShopItem[] = SHOP.categories.flatMap((c) => c.items);

export const SLOT_OF: Record<ShopItem['type'], 'frame' | 'nameplate' | 'effect' | 'boost'> = {
	frame: 'frame',
	nameplate: 'nameplate',
	profile_effect: 'effect',
	boost: 'boost'
};

export const findItem = (id: string) => SHOP_ITEMS.find((i) => i.id === id);
