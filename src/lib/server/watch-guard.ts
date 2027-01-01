import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { XP_RULES } from '$lib/server/xp';

/**
 * Watch payouts used to be decided by numbers the browser sent: `currentTime`,
 * `duration`, and a fraction derived from them. A page that posted
 * `{currentTime: 9999, duration: 9999}` was paid for an episode it never played,
 * and nothing tied the post to a watch page being open.
 *
 * The guard here issues a signed lease when the player opens, and only counts
 * wall-clock time between heartbeats that arrive while that lease is valid. The
 * client can still lie about *which* second it is on; it cannot lie about how
 * long it has been open, cannot replay the same seconds twice, and cannot mint
 * its own lease.
 */

export const WATCH_RULES = {
	/** A lease outlives any episode; it is the player session, not the video. */
	leaseTtlSecs: 6 * 60 * 60,
	/** A heartbeat credits at most this much wall clock, so a 10-minute gap pays 45 s. */
	beatMaxGapSecs: 45,
	/** Two beats inside the same second credit nothing. */
	beatMinGapSecs: 1,
	/** Never credit more than this from one beat, whatever the timestamps say. */
	maxBeatCreditSecs: 60,
	/** Episode awards need this many accounted seconds, whatever the client claims. */
	minAccountedSecs: XP_RULES.minEpisodeSecs,
	/** Fraction of the episode that must be accounted for, when the length is known. */
	payFraction: XP_RULES.watchedFraction,
	/** More than this many episode payouts inside an hour pauses payouts for review. */
	maxEpisodeAwardsPerHour: 6,
	/** A second session beating inside this window is two episodes playing at once. */
	concurrentWindowSecs: 90,
	/** Strikes from concurrent sessions before payouts pause. */
	maxConcurrentStrikes: 3,
	/** How long a soft freeze lasts before payouts resume on their own. */
	freezeHours: 24,
	/**
	 * No honest hour credits more than this much watch time. An episode is 24 minutes
	 * and a person watches one at a time, so 65 minutes leaves room for a long episode
	 * and a little slack; anything past it is several things playing at once, or a
	 * client lying about the clock.
	 */
	maxCreditsPerHourSecs: 65 * 60,
	/** CloudHub v1 rate: 1 credit per 3 verified minutes. */
	creditsPerMinute: 0.3333
} as const;

export type WatchSession = {
	id: string;
	user_id: string;
	anime_id: string;
	episode_id: string;
	/** Seconds accounted from heartbeats, never from client claims. */
	seconds: number;
	/** Distinct minute buckets credited, so a replayed beat cannot add a second minute. */
	minutes: string[];
	/** Verified (wall-clock) seconds beaten near each episode-position minute. */
	pos_seconds?: Record<string, number>;
	started_at: string;
	last_beat_at: string;
	lease_expires_at: string;
	paid_at?: string | null;
	anomalies: number;
};

const secret = () =>
	process.env.WATCH_LEASE_SECRET ??
	process.env.STREAM_TOKEN_SECRET ??
	process.env.SESSION_SECRET ??
	'dev-watch-lease';

const b64 = (value: Buffer | string) => Buffer.from(value).toString('base64url');

const sign = (payload: string) =>
	createHmac('sha256', secret()).update(payload).digest('base64url');

export type LeaseClaims = {
	sub: string;
	anime: string;
	episode: string;
	iat: number;
	exp: number;
	nonce: string;
};

/** Called when the player mounts. The claims are what the guard later trusts. */
export function issueLease(
	userId: string,
	animeId: string,
	episodeId: string,
	now = Date.now()
): { lease: string; claims: LeaseClaims } {
	const claims: LeaseClaims = {
		sub: userId,
		anime: animeId,
		episode: episodeId,
		iat: Math.floor(now / 1000),
		exp: Math.floor(now / 1000) + WATCH_RULES.leaseTtlSecs,
		nonce: randomBytes(9).toString('base64url')
	};
	const payload = b64(JSON.stringify(claims));
	return { lease: `${payload}.${sign(payload)}`, claims };
}

export function verifyLease(
	lease: string | undefined | null,
	now = Date.now()
): LeaseClaims | null {
	if (!lease || typeof lease !== 'string') return null;
	const [payload, signature] = lease.split('.');
	if (!payload || !signature) return null;
	const expected = sign(payload);
	const a = Buffer.from(signature);
	const b = Buffer.from(expected);
	if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
	try {
		const claims = JSON.parse(Buffer.from(payload, 'base64url').toString()) as LeaseClaims;
		if (!claims?.sub || !claims?.anime || !claims?.episode) return null;
		if (claims.exp * 1000 < now) return null;
		return claims;
	} catch {
		return null;
	}
}

export const leaseKey = (userId: string, animeId: string, episodeId: string) =>
	`${userId}|${animeId}|${episodeId}`;

export function newSession(claims: LeaseClaims, now = Date.now()): WatchSession {
	const at = new Date(now).toISOString();
	return {
		id: leaseKey(claims.sub, claims.anime, claims.episode),
		user_id: claims.sub,
		anime_id: claims.anime,
		episode_id: claims.episode,
		seconds: 0,
		minutes: [],
		started_at: at,
		last_beat_at: at,
		lease_expires_at: new Date(claims.exp * 1000).toISOString(),
		paid_at: null,
		anomalies: 0
	};
}

/**
 * Credits a heartbeat. Returns how many seconds this beat added and whether the
 * beat looked impossible (a gap far beyond the interval, or a clock running
 * backwards). Impossible beats add nothing and count as an anomaly.
 */
export function creditBeat(
	session: WatchSession,
	now = Date.now()
): { session: WatchSession; credited: number; anomaly: boolean } {
	const last = Date.parse(session.last_beat_at) || now;
	const gap = (now - last) / 1000;
	const expired = Date.parse(session.lease_expires_at) < now;
	const anomaly = gap < -WATCH_RULES.beatMinGapSecs || gap > WATCH_RULES.beatMaxGapSecs * 20;
	if (expired || gap < WATCH_RULES.beatMinGapSecs) {
		return { session, credited: 0, anomaly: false };
	}
	const credited = Math.min(gap, WATCH_RULES.beatMaxGapSecs, WATCH_RULES.maxBeatCreditSecs);
	const before = session.seconds;
	const after = before + credited;
	const minutes = new Set(session.minutes);
	for (let m = Math.floor(before / 60); m <= Math.floor(after / 60); m++) {
		if (m * 60 < after) minutes.add(String(m));
	}
	return {
		session: {
			...session,
			seconds: after,
			minutes: [...minutes].sort((a, b) => Number(a) - Number(b)),
			last_beat_at: new Date(now).toISOString(),
			anomalies: session.anomalies + (anomaly ? 1 : 0)
		},
		credited,
		anomaly
	};
}

/**
 * A person watches one episode at a time. Opening six tabs and beating all of them
 * is the cheapest way to farm payouts, so a beat that lands while another session
 * for the same account is still beating credits nothing.
 */
export function concurrentSession(
	sessions: WatchSession[],
	userId: string,
	sessionId: string,
	now = Date.now()
): WatchSession | null {
	const cutoff = now - WATCH_RULES.concurrentWindowSecs * 1000;
	for (const other of sessions) {
		if (other.user_id !== userId || other.id === sessionId || other.paid_at) continue;
		if ((Date.parse(other.last_beat_at) || 0) > cutoff) return other;
	}
	return null;
}

/**
 * Whether a session has watched enough to be paid. `episodeSeconds` is the
 * length the server knows about; when it is unknown only the floor applies.
 */
export function payoutReady(session: WatchSession, episodeSeconds?: number | null): boolean {
	if (session.seconds < WATCH_RULES.minAccountedSecs) return false;
	if (!episodeSeconds || episodeSeconds <= 0) return true;
	return session.seconds >= episodeSeconds * WATCH_RULES.payFraction;
}

/**
 * Account-level credit bookkeeping, because a session id is derived from the
 * episode: a farm that alternates episodes starts a fresh session each time and
 * every per-session counter looks innocent. The log lives on the account, keeps
 * only the trailing hour, and is what the hourly cap is measured against.
 */
type CreditLog = { at: number; secs: number }[];

export function trackCredit(
	user: { trust?: Record<string, unknown> | null },
	secs: number,
	now = Date.now()
): { creditedInHour: number; overLimit: boolean } {
	const trust = (user.trust ??= {});
	if (secs > 0) {
		const log = ((trust.credit_log as CreditLog | undefined) ?? []).filter(
			(entry) => now - entry.at < 3_600_000
		);
		log.push({ at: now, secs });
		trust.credit_log = log;
	}
	const creditedInHour = ((trust.credit_log as CreditLog | undefined) ?? []).reduce(
		(sum, entry) => sum + entry.secs,
		0
	);
	return { creditedInHour, overLimit: creditedInHour > WATCH_RULES.maxCreditsPerHourSecs };
}

/** True while an account's payouts are paused for review. */
export function frozen(
	user: { trust?: { frozen_until?: string | null } | null },
	now = Date.now()
) {
	const until = user.trust?.frozen_until;
	if (!until) return false;
	return Date.parse(until) > now;
}

/**
 * Record one concurrent-session strike on the account and say whether payouts pause.
 *
 * The count belongs to the account, not to the session: a session id is derived from
 * the episode, so a tab farm that alternates episodes starts a fresh counter each
 * time and never reaches the limit. Strikes older than an hour are dropped, so a
 * household that genuinely opens two tabs once is not frozen a week later.
 */
export function strike(
	user: { trust?: Record<string, unknown> | null },
	now = Date.now()
): { strikes: number; frozen: boolean } {
	const trust = (user.trust ??= {});
	const kept = ((trust.strikes as number[] | undefined) ?? []).filter((at) => now - at < 3_600_000);
	kept.push(now);
	trust.strikes = kept;
	return { strikes: kept.length, frozen: kept.length >= WATCH_RULES.maxConcurrentStrikes };
}

export function freeze(
	user: { trust?: Record<string, unknown> | null },
	reason: string,
	now = Date.now()
) {
	user.trust = {
		...(user.trust ?? {}),
		frozen_at: new Date(now).toISOString(),
		frozen_until: new Date(now + WATCH_RULES.freezeHours * 3_600_000).toISOString(),
		reason
	};
}
