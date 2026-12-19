import { XP_RULES } from '$lib/server/xp';

/**
 * Pure award arithmetic for the XP economy. Every rule here is the one the site
 * publishes on /guides/level-system, expressed in display units (real XP / 100),
 * which is the unit `user.xp` is stored in.
 *
 * A decision is `{ amount, reason, key }`: `key` dedupes the award, `reason` is
 * what the history line reads, and `amount` of zero means "logged, paid nothing"
 * — the original records those too ("Less than 50% of it actually played — No XP").
 */

export type AwardRow = {
	user_id: string;
	key: string;
	amount: number;
	reason: string;
	at: string;
};

export type Decision = { amount: number; reason: string; key: string };

const dayOf = (iso: string) => iso.slice(0, 10);
const sameDay = (at: string, now: string) => dayOf(at) === dayOf(now);

// A refusal is logged with amount 0 and must not consume the key.
const awarded = (ledger: AwardRow[], key: string) =>
	ledger.some((row) => row.key === key && row.amount > 0);

const paidOn = (ledger: AwardRow[], now: string, path: string) =>
	ledger.filter((row) => row.amount > 0 && row.key.includes(path) && sameDay(row.at, now)).length;

const socialCap = (level: number) =>
	level >= XP_RULES.socialBoostLevel ? XP_RULES.socialBoostCapPerDay : XP_RULES.socialCapPerDay;

export const episodeAward = (input: {
	ledger: AwardRow[];
	animeId: string;
	episodeId: string;
	watchedFraction: number;
	seconds: number;
	level: number;
	at: string;
}): Decision => {
	const key = `episode:${input.animeId}:${input.episodeId}`;
	if (awarded(input.ledger, key)) return { amount: 0, reason: 'Episode already paid', key };
	if (input.seconds < XP_RULES.minEpisodeSecs)
		return { amount: 0, reason: 'Episode too short to pay', key };
	if (input.watchedFraction < XP_RULES.watchedFraction)
		return { amount: 0, reason: 'Less than 50% of it actually played', key };
	const paid = paidOn(input.ledger, input.at, 'episode:');
	if (paid >= XP_RULES.episodesMaxPerDay)
		return { amount: 0, reason: 'Episode daily limit reached', key };
	return {
		amount: paid < XP_RULES.episodesFullPerDay ? XP_RULES.episodeFull : XP_RULES.episodeDiminished,
		reason: 'Episode watched',
		key
	};
};

export const socialAward = (input: {
	ledger: AwardRow[];
	id: string;
	kind: 'comment' | 'post' | 'rating' | 'post-comment';
	length: number;
	level: number;
	at: string;
}): Decision => {
	const key = `social:${input.kind}:${input.id}`;
	if (awarded(input.ledger, key)) return { amount: 0, reason: 'Already paid', key };
	if (input.kind !== 'rating' && input.length < XP_RULES.minCommentChars)
		return { amount: 0, reason: 'Too short to pay', key };
	if (paidOn(input.ledger, input.at, 'social:') >= socialCap(input.level))
		return { amount: 0, reason: 'Daily social limit reached', key };
	const base = input.kind === 'post-comment' ? XP_RULES.socialPostComment : XP_RULES.social;
	return {
		amount: input.level >= XP_RULES.socialBoostLevel ? base * XP_RULES.socialBoost : base,
		reason: input.kind === 'post-comment' ? 'Commented on a post' : 'Comment posted',
		key
	};
};

export const completionAward = (input: {
	ledger: AwardRow[];
	animeId: string;
	hasHistory: boolean;
	at: string;
}): Decision => {
	const key = `completion:${input.animeId}`;
	if (awarded(input.ledger, key)) return { amount: 0, reason: 'Series already paid', key };
	if (!input.hasHistory) return { amount: 0, reason: 'No watch history behind it', key };
	if (paidOn(input.ledger, input.at, 'completion:') >= XP_RULES.completionsPerDay)
		return { amount: 0, reason: 'Daily completion limit reached', key };
	return { amount: XP_RULES.completion, reason: 'Finished series', key };
};

/** The first episode of a UTC day pays the streak, and only then does it grow. */
export const streakAward = (input: {
	ledger: AwardRow[];
	streak: number;
	lastPaidDay: string | null;
	at: string;
}): { decision: Decision; streak: number } => {
	const today = dayOf(input.at);
	const key = `streak:${today}`;
	if (input.lastPaidDay === today)
		return {
			decision: { amount: 0, reason: 'Streak already paid today', key },
			streak: input.streak
		};
	const yesterday = new Date(Date.parse(`${today}T00:00:00Z`) - 86_400_000)
		.toISOString()
		.slice(0, 10);
	const streak = input.lastPaidDay === yesterday ? input.streak + 1 : 1;
	const amount = Math.min(
		XP_RULES.streakMax,
		XP_RULES.streakBase + XP_RULES.streakStep * Math.max(0, streak - 1)
	);
	return { decision: { amount, reason: `Daily streak · day ${streak}`, key }, streak };
};

/** Chat pays once per six-hour window, for accounts at the boost level and up. */
export const chatAward = (input: {
	ledger: AwardRow[];
	level: number;
	length: number;
	at: string;
}): Decision => {
	const hour = Number(input.at.slice(11, 13));
	const window = `chat:${dayOf(input.at)}T${String(hour - (hour % XP_RULES.chatWindowHours)).padStart(2, '0')}`;
	if (input.level < XP_RULES.chatMinLevel)
		return { amount: 0, reason: 'Chat pays from level 80', key: window };
	if (input.length < XP_RULES.minCommentChars)
		return { amount: 0, reason: 'Too short to pay', key: window };
	if (awarded(input.ledger, window))
		return { amount: 0, reason: 'Window already paid', key: window };
	if (paidOn(input.ledger, input.at, 'chat:') >= 4)
		return { amount: 0, reason: 'Daily chat limit reached', key: window };
	return { amount: XP_RULES.chat, reason: 'Chat message', key: window };
};
