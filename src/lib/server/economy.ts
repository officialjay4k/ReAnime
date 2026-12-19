/**
 * Selenite economy rules: the quest board defaults and the daily claim curve.
 * Shop stock is not here — it lives in the store and is written by an admin.
 */
import { save, type User } from '$lib/server/db';
import { applyAward } from '$lib/server/store';

export interface Quest {
	id: string;
	title: string;
	description: string;
	goal: number;
	reward: number;
	kind: 'daily' | 'weekly';
}

export const QUESTS: Quest[] = [
	{
		id: 'watch_3',
		title: 'Watch 3 episodes',
		description: 'Any show, any server.',
		goal: 3,
		reward: 75,
		kind: 'daily'
	},
	{
		id: 'comment_1',
		title: 'Leave a comment',
		description: 'Say something on an episode you finished.',
		goal: 1,
		reward: 40,
		kind: 'daily'
	},
	{
		id: 'daily_claim',
		title: 'Claim your daily card',
		description: 'One free card every day.',
		goal: 1,
		reward: 30,
		kind: 'daily'
	},
	{
		id: 'watchlist_1',
		title: 'Add a show to your watchlist',
		description: 'Keep track of what you plan to watch.',
		goal: 1,
		reward: 40,
		kind: 'daily'
	},
	{
		id: 'rate_5',
		title: 'Rate 5 shows',
		description: 'Tell us what you thought.',
		goal: 5,
		reward: 120,
		kind: 'weekly'
	}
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
	user.seleniteEarned = (user.seleniteEarned ?? 0) + reward.selenite;
	// The claim pays XP through the award ledger, so it can level the account up
	// and shows in the history like every other payment.
	applyAward(user, {
		amount: reward.xp,
		reason: `Daily claim · day ${rewardIndex + 1}`,
		key: `daily:${dayKey()}`
	});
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
