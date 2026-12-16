/**
 * Selenite economy: shop catalogue, quests, and the daily claim.
 * Shapes follow the observed `/api/v1/shop`, `/api/v1/card/claim` and
 * `/api/v1/user/shop/claim` payloads.
 */
import { save, type User } from './db';

export interface ShopItem {
id: string;
name: string;
description: string;
price: number;
slot: 'frame' | 'nameplate' | 'effect' | 'card' | 'boost';
rarity: 'common' | 'rare' | 'epic' | 'legendary' | 'mythic';
collection: string;
views: number;
preview: string;
}

const slug = (name: string) =>
name
.toLowerCase()
.replace(/[^a-z0-9]+/g, '_')
.replace(/^_|_$/g, '');

type Row = [name: string, price: number, rarity: ShopItem['rarity'], views: number, preview: string];

const build = (slot: ShopItem['slot'], collection: string, rows: Row[]): ShopItem[] =>
rows.map(([name, price, rarity, views, preview]) => ({
id: `${slug(name)}_${slot}_${price}`,
name,
description: `${name} — ${collection.toLowerCase()} item.`,
price,
slot,
rarity,
collection,
views,
preview
}));

export const SHOP_ITEMS: ShopItem[] = [
...build('frame', 'Christmas 2026', [
['Aurora Icefox', 1000, 'mythic', 234, 'icefox'],
['Aurora Icicles', 1000, 'mythic', 96, 'icicles'],
['Frost Seraph', 900, 'mythic', 82, 'seraph'],
['Marvel Rivals S5.5', 50, 'common', 414, 'rivals'],
['Lunar Wolf', 900, 'mythic', 96, 'wolf'],
['Dream Waves (Blue)', 75, 'common', 56, 'waves-blue'],
['Dream Waves (White)', 75, 'common', 43, 'waves-white'],
['Dream Waves (Green)', 75, 'common', 27, 'waves-green'],
['Snow Leopard', 75, 'common', 77, 'leopard'],
['Masters Santiago Dan', 75, 'mythic', 42, 'santiago'],
['Black iPhone 2', 50, 'common', 52, 'iphone'],
['Frosty Helmet', 65, 'common', 58, 'helmet'],
['Electric Aura (Icy)', 65, 'epic', 54, 'electric'],
['Ambient Ripple (Arctic)', 50, 'rare', 61, 'ripple'],
['Boss Bear (Polar)', 75, 'legendary', 29, 'bear']
]),
...build('nameplate', 'Nameplates', [
['Washí', 25, 'common', 91, 'gradient'],
['Sakura Drift', 50, 'rare', 265, 'gradient'],
['Rainline', 50, 'rare', 299, 'gradient'],
['Tidal', 50, 'rare', 80, 'gradient'],
['Ember', 100, 'legendary', 155, 'gradient'],
['Circuit', 100, 'legendary', 64, 'gradient'],
['Moonlit', 100, 'legendary', 208, 'gradient'],
['Aurora', 125, 'mythic', 50, 'gradient'],
['Crimson Slash', 125, 'mythic', 194, 'gradient'],
['Selenite', 50, 'rare', 311, 'gradient'],
['Matcha', 25, 'common', 75, 'gradient'],
['Peach', 25, 'common', 67, 'gradient'],
['Firefly', 50, 'rare', 87, 'gradient'],
['First Snow', 50, 'rare', 83, 'gradient'],
['Momiji', 50, 'rare', 81, 'gradient'],
['Bubblegum', 50, 'rare', 83, 'gradient'],
['Matsuri', 175, 'mythic', 31, 'gradient'],
['Seraph', 175, 'mythic', 36, 'gradient'],
['Starfall', 175, 'mythic', 73, 'gradient'],
['Royal', 100, 'legendary', 208, 'gradient']
]),
...build('effect', 'Profile Effects', [
['Rajin', 200, 'mythic', 53, 'bolt'],
['Nebula', 200, 'mythic', 78, 'stars'],
['Kouchou', 200, 'mythic', 42, 'butterfly'],
['Sakura Storm', 125, 'legendary', 314, 'petals'],
['Starfall', 125, 'legendary', 95, 'stars'],
['Kouchou', 125, 'legendary', 55, 'butterfly'],
['Kol', 125, 'legendary', 36, 'spark'],
['Kurage', 125, 'legendary', 13, 'jelly'],
['Cinder', 125, 'legendary', 10, 'embers'],
['Rajin', 150, 'legendary', 42, 'bolt'],
['Crimson Slash', 150, 'legendary', 96, 'slash'],
['Hanabi', 150, 'legendary', 20, 'fireworks'],
['Frostbite', 150, 'legendary', 36, 'frost'],
['Arcana', 150, 'legendary', 36, 'arcana'],
['Kitsune', 150, 'legendary', 36, 'kitsune'],
['Oni', 150, 'legendary', 22, 'oni'],
['Onmyo', 150, 'legendary', 139, 'onmyo'],
['Seraph', 175, 'mythic', 80, 'seraph'],
['Rift', 175, 'mythic', 42, 'rift'],
['Coronation', 200, 'mythic', 79, 'corona'],
['Phoenix', 200, 'mythic', 82, 'phoenix'],
['Limit Break', 200, 'mythic', 42, 'limit'],
['Tentatlu', 175, 'mythic', 17, 'tentacle'],
['Eclipse', 175, 'mythic', 38, 'eclipse'],
['Ryu', 200, 'mythic', 70, 'dragon'],
['Supernova', 200, 'mythic', 82, 'supernova'],
['Singularity', 200, 'mythic', 61, 'blackhole']
]),
...build('boost', 'Boosts', [['Streak restore', 350, 'mythic', 0, 'boost']])
];

export interface Quest {
	id: string;
	title: string;
	description: string;
	goal: number;
	reward: number;
	seedProgress: number;
	kind: 'daily' | 'weekly';
}

export const QUESTS: Quest[] = [
	{ id: 'watch_3', title: 'Watch 3 episodes', description: 'Any show, any server.', goal: 3, reward: 75, seedProgress: 1, kind: 'daily' },
	{ id: 'comment_1', title: 'Leave a comment', description: 'Say something on an episode you finished.', goal: 1, reward: 40, seedProgress: 0, kind: 'daily' },
	{ id: 'daily_claim', title: 'Claim your daily card', description: 'One free card every day.', goal: 1, reward: 30, seedProgress: 0, kind: 'daily' },
	{ id: 'party_join', title: 'Join a watch party', description: 'Watch something together.', goal: 1, reward: 60, seedProgress: 1, kind: 'weekly' },
	{ id: 'rate_5', title: 'Rate 5 shows', description: 'Tell us what you thought.', goal: 5, reward: 120, seedProgress: 2, kind: 'weekly' }
];

const dayKey = (d = new Date()) => d.toISOString().slice(0, 10);

export function dailyState(user: User) {
	const claimedToday = user.last_claim === dayKey();
	const streak = user.streak ?? 0;
	return {
		success: true,
		claimed: claimedToday,
		streak,
		next_available_at: new Date(new Date().setUTCHours(24, 0, 0, 0)).toISOString(),
		rewards: [
			{ day: 1, selenite: 25, xp: 20 },
			{ day: 2, selenite: 30, xp: 25 },
			{ day: 3, selenite: 40, xp: 30 },
			{ day: 4, selenite: 50, xp: 40 },
			{ day: 5, selenite: 65, xp: 50 },
			{ day: 6, selenite: 80, xp: 60 },
			{ day: 7, selenite: 150, xp: 100, card: true }
		]
	};
}

export function claimDaily(user: User) {
	const state = dailyState(user);
	if (state.claimed) return { ...state, success: false, message: 'Already claimed today' };
	const rewardIndex = Math.min(6, user.streak % 7);
	const reward = state.rewards[rewardIndex];
	user.streak = (user.streak ?? 0) + 1;
	user.last_claim = dayKey();
	user.selenite += reward.selenite;
	user.xp += reward.xp;
	save();
	return {
		success: true,
		claimed: true,
		streak: user.streak,
		reward,
		selenite: user.selenite,
		messages: [`Claimed day ${rewardIndex + 1}`, `+${reward.selenite} Selenite`, `+${reward.xp} XP`]
	};
}
