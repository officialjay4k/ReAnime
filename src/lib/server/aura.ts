/**
 * Selenite — the spendable currency. `Selenite = aura − spent`, so spending lowers
 * the wallet but never rank. The earn table is the one on /guides/selenite; amounts
 * are whole units, not display hundreds.
 */

export type AuraRow = {
	user_id: string;
	key: string;
	amount: number;
	reason: string;
	at: string;
};

export type AuraDecision = { amount: number; reason: string; key: string };

const dayOf = (iso: string) => iso.slice(0, 10);

const awarded = (ledger: AuraRow[], key: string) =>
	ledger.some((row) => row.key === key && row.amount > 0);

const paidOn = (ledger: AuraRow[], now: string, path: string) =>
	ledger.filter((row) => row.amount > 0 && row.key.startsWith(path) && dayOf(row.at) === dayOf(now))
		.length;

export const AURA_RULES = {
	watchlistAdd: 1,
	watchlistPerDay: 10,
	rating: 1,
	ratingPerDay: 10,
	comment: 1,
	post: 2,
	likeReceived: 1,
	minCommentChars: 20,
	/** Likes from accounts younger than this, or with no episodes behind them, pay nothing. */
	likerMinAccountDays: 3
} as const;

export const auraWatchlist = (input: {
	ledger: AuraRow[];
	animeId: string;
	at: string;
}): AuraDecision => {
	const key = `aura:watchlist:${input.animeId}`;
	if (awarded(input.ledger, key)) return { amount: 0, reason: 'Already added before', key };
	if (paidOn(input.ledger, input.at, 'aura:watchlist:') >= AURA_RULES.watchlistPerDay)
		return { amount: 0, reason: 'Daily watchlist limit reached', key };
	return { amount: AURA_RULES.watchlistAdd, reason: 'Added to watchlist', key };
};

export const auraRating = (input: {
	ledger: AuraRow[];
	animeId: string;
	at: string;
}): AuraDecision => {
	const key = `aura:rating:${input.animeId}`;
	if (awarded(input.ledger, key)) return { amount: 0, reason: 'Already rated before', key };
	if (paidOn(input.ledger, input.at, 'aura:rating:') >= AURA_RULES.ratingPerDay)
		return { amount: 0, reason: 'Daily rating limit reached', key };
	return { amount: AURA_RULES.rating, reason: 'Rated an anime', key };
};

export const auraComment = (input: {
	ledger: AuraRow[];
	id: string;
	length: number;
	at: string;
}): AuraDecision => {
	const key = `aura:comment:${input.id}`;
	if (awarded(input.ledger, key)) return { amount: 0, reason: 'Already paid', key };
	if (input.length < AURA_RULES.minCommentChars)
		return { amount: 0, reason: 'Too short to pay', key };
	return { amount: AURA_RULES.comment, reason: 'Comment posted', key };
};

export const auraPost = (input: { ledger: AuraRow[]; id: string; at: string }): AuraDecision => {
	const key = `aura:post:${input.id}`;
	if (awarded(input.ledger, key)) return { amount: 0, reason: 'Already paid', key };
	return { amount: AURA_RULES.post, reason: 'Community post', key };
};

export const auraLike = (input: {
	ledger: AuraRow[];
	id: string;
	selfLike: boolean;
	likerAgeDays: number;
	likerEpisodes: number;
	at: string;
}): AuraDecision => {
	const key = `aura:like:${input.id}`;
	if (awarded(input.ledger, key)) return { amount: 0, reason: 'Already paid', key };
	if (input.selfLike) return { amount: 0, reason: 'Self-like', key };
	if (input.likerAgeDays < AURA_RULES.likerMinAccountDays)
		return { amount: 0, reason: 'New account', key };
	if (input.likerEpisodes === 0) return { amount: 0, reason: 'No episodes watched', key };
	return { amount: AURA_RULES.likeReceived, reason: 'Someone liked your comment', key };
};
