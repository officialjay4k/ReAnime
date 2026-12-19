import { db, levelFromXp, xpForLevel, tierFor, MAX_LEVEL, type User } from '$lib/server/db';
import { byId } from '$lib/server/store';

/** Constants as published on /xp (see docs/reanime-notes/ENDPOINTS.md#xp). */
export const XP_RULES = {
	episodeFull: 10,
	episodeDiminished: 2,
	episodesFullPerDay: 8,
	episodesMaxPerDay: 40,
	episodeMinGapSecs: 180,
	minEpisodeSecs: 240,
	completion: 50,
	completionsPerDay: 2,
	social: 5,
	socialCapPerDay: 20,
	socialPostComment: 1,
	socialBoost: 2,
	socialBoostLevel: 80,
	socialBoostCapPerDay: 40,
	socialBoosted: false,
	chat: 1,
	chatMinLevel: 80,
	chatWindowHours: 6,
	minCommentChars: 20,
	streakBase: 20,
	streakStep: 5,
	streakMax: 50,
	watchedFraction: 0.5,
	watchlistSelenitePerDay: 10,
	ratingSelenitePerDay: 10,
	displayMultiplier: 100
} as const;

const dayOf = (value?: string | null) => String(value ?? '').slice(0, 10);
const utcToday = () => new Date().toISOString().slice(0, 10);

const lastDays = (count: number) => {
	const out: string[] = [];
	const now = new Date();
	for (let i = count - 1; i >= 0; i--) {
		const d = new Date(now.getTime() - i * 86_400_000);
		out.push(d.toISOString().slice(0, 10));
	}
	return out;
};

const reasonTitle: Record<string, string> = {
	aura_watchlist_add: 'Added to watchlist',
	aura_chess_stake: 'Chess stake',
	aura_chess_back: 'Chess stake returned',
	episode_xp: 'Episode watched',
	completion_xp: 'Finished series',
	social_xp: 'Comment posted',
	skip_skipped: 'Episode skipped'
};

export interface XpHistoryLine {
	time: string;
	reason: string;
	delta: number;
	anime?: { id: string; slug: string; title: string; titleRomaji?: string; cover: string };
	episode?: number;
}

const xpForDay = (row: {
	episodes: number;
	completions: number;
	streak: number;
	social: number;
}) => {
	const full =
		Math.min(row.episodes, XP_RULES.episodesFullPerDay) *
		XP_RULES.episodeFull *
		XP_RULES.displayMultiplier;
	const extra = Math.max(
		0,
		Math.min(row.episodes, XP_RULES.episodesMaxPerDay) - XP_RULES.episodesFullPerDay
	);
	return (
		full +
		extra * XP_RULES.episodeDiminished * XP_RULES.displayMultiplier +
		Math.min(row.completions, XP_RULES.completionsPerDay) *
			XP_RULES.completion *
			XP_RULES.displayMultiplier +
		Math.min(row.social, XP_RULES.socialCapPerDay) * XP_RULES.social * XP_RULES.displayMultiplier +
		row.streak
	);
};

export function xpPage(user: User) {
	const store = db();
	const today = utcToday();
	const days = lastDays(30);

	const watched = store.progress.filter((p) => p.user_id === user.id);
	const watchlist = store.watchlist.filter((w) => w.user_id === user.id);
	const comments = store.comments.filter((c) => c.user_id === user.id);

	const episodesOn = (day: string) =>
		new Set(
			watched.filter((p) => dayOf(p.updated_at) === day).map((p) => `${p.anime_id}:${p.episode_id}`)
		).size;
	const completionsOn = (day: string) =>
		watchlist.filter((w) => w.status === 'Completed' && dayOf(w.updated_at) === day).length;
	const socialOn = (day: string) => comments.filter((c) => dayOf(c.created_at) === day).length;

	const series = days.map((day) => ({
		day,
		episodes: episodesOn(day),
		completions: completionsOn(day),
		streak: 0,
		social: socialOn(day),
		skipped: 0
	}));

	const totals = series.reduce(
		(acc, row) => {
			const xp = xpForDay(row);
			acc.total += xp;
			acc.bestDay = Math.max(acc.bestDay, xp);
			if (xp > 0) acc.daysEarned += 1;
			return acc;
		},
		{ total: 0, bestDay: 0, daysEarned: 0 }
	);

	const todayRow = series.find((row) => row.day === today) ?? {
		day: today,
		episodes: 0,
		completions: 0,
		streak: 0,
		social: 0,
		skipped: 0
	};

	const { level, into } = levelFromXp(user.xp);
	const tier = tierFor(level);

	const card = (id: string) => {
		const anime = byId(id);
		if (!anime) return undefined;
		return {
			id: anime.anime_id,
			slug: anime.anime_id,
			title: anime.title.english || anime.title.romaji,
			titleRomaji: anime.title.romaji,
			cover: anime.cover_image?.large ?? anime.cover_image?.medium ?? ''
		};
	};

	const history: XpHistoryLine[] = [];
	// Once awards are recorded, the ledger is the history; the derived lines below
	// only cover accounts that predate it.
	const ledger = (store.xp_awards ?? []).filter((row) => row.user_id === user.id);
	const auraRows = (store.aura_awards ?? []).filter((row) => row.user_id === user.id);
	for (const row of auraRows) {
		const animeId = row.key.split(':')[2];
		history.push({
			time: row.at,
			reason: row.reason,
			delta: row.amount,
			anime: row.key.startsWith('aura:watchlist:') && animeId ? card(animeId) : undefined
		});
	}
	for (const row of ledger) {
		const animeId = row.key.split(':')[1];
		history.push({
			time: row.at,
			reason: row.reason,
			delta: row.amount * XP_RULES.displayMultiplier,
			anime: animeId ? card(animeId) : undefined,
			episode: row.key.startsWith('episode:')
				? Number(row.key.split(':')[2]?.split(':').pop()) || undefined
				: undefined
		});
	}
	for (const row of ledger.length ? [] : watchlist) {
		history.push({
			time: row.added_at,
			reason: 'aura_watchlist_add',
			delta: 1,
			anime: card(row.anime_id)
		});
	}
	for (const c of ledger.length ? [] : comments) {
		history.push({ time: c.created_at, reason: 'social_xp', delta: 0 });
	}
	for (const p of ledger.length ? [] : watched) {
		history.push({
			time: p.updated_at,
			reason: 'episode_xp',
			delta: 0,
			episode: Number(p.episode_id.split(':').pop()) || undefined,
			anime: card(p.anime_id)
		});
	}

	history.sort((a, b) => (a.time < b.time ? 1 : -1));

	const resetAt = new Date(Date.parse(`${today}T00:00:00Z`) + 86_400_000)
		.toISOString()
		.replace('.000Z', 'Z');

	return {
		success: true,
		level: {
			level,
			maxLevel: MAX_LEVEL,
			xp: user.xp,
			xpIntoLevel: into,
			xpLevelCost: xpForLevel(level),
			bestStreak: user.streak ?? 0,
			streakDays: user.streak ?? 0
		},
		tier,
		rules: XP_RULES,
		selenite: {
			aura: user.selenite,
			spent: user.seleniteSpent ?? 0,
			available: user.selenite
		},
		today: {
			bestStreak: user.streak ?? 0,
			completions: todayRow.completions,
			day: today,
			episodes: todayRow.episodes,
			resetAt,
			social: todayRow.social,
			streakBonus: XP_RULES.streakBase * XP_RULES.displayMultiplier,
			streakBonusPaid: false,
			streakDays: user.streak ?? 0,
			streakTicked: false
		},
		days: series,
		history: history.slice(0, 120),
		totals: {
			earnedToday: xpForDay(todayRow),
			total: totals.total,
			bestDay: totals.bestDay,
			daysEarned: totals.daysEarned,
			ofDays: series.length
		}
	};
}

export const xpReasonTitle = (reason: string) => reasonTitle[reason] ?? reason;
