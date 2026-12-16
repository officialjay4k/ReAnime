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
	slot: 'frame' | 'nameplate' | 'effect' | 'card';
	rarity: 'common' | 'rare' | 'epic' | 'legendary';
	preview: string;
}

export const SHOP_ITEMS: ShopItem[] = [
	{ id: 'solar_orbit', name: 'Solar Orbit', description: 'A slow ring of light that circles your avatar.', price: 900, slot: 'frame', rarity: 'epic', preview: 'ring' },
	{ id: 'sakura_ring', name: 'Sakura Ring', description: 'Petals drift around the frame edge.', price: 700, slot: 'frame', rarity: 'rare', preview: 'petals' },
	{ id: 'frost_edge', name: 'Frost Edge', description: 'A cold blue rim that frosts over on hover.', price: 450, slot: 'frame', rarity: 'common', preview: 'rim' },
	{ id: 'ember_crown', name: 'Ember Crown', description: 'Legends only. Embers rise from the bottom edge.', price: 2400, slot: 'frame', rarity: 'legendary', preview: 'embers' },
	{ id: 'momiji', name: 'Momiji', description: 'Autumn leaves in the nameplate gradient.', price: 600, slot: 'nameplate', rarity: 'rare', preview: 'gradient' },
	{ id: 'sakura', name: 'Sakura', description: 'Soft pink gradient with a slow shimmer.', price: 600, slot: 'nameplate', rarity: 'rare', preview: 'gradient' },
	{ id: 'midnight', name: 'Midnight', description: 'Deep indigo plated name.', price: 300, slot: 'nameplate', rarity: 'common', preview: 'gradient' },
	{ id: 'aurora', name: 'Aurora', description: 'A living gradient that shifts as you scroll.', price: 1800, slot: 'effect', rarity: 'legendary', preview: 'aurora' },
	{ id: 'stardust', name: 'Stardust', description: 'Faint stars across your profile header.', price: 1200, slot: 'effect', rarity: 'epic', preview: 'stars' },
	{ id: 'winter_card', name: 'Winter Card', description: 'A profile card skin for the winter season.', price: 500, slot: 'card', rarity: 'common', preview: 'card' }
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
