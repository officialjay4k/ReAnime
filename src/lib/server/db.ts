import { avatarOf } from '$lib/avatar';
import { attributedOnly } from '$lib/server/comment-visibility';
import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
import { compareSync } from 'bcryptjs';

import {
	storeEnabled,
	ensureSchema,
	loadDoc,
	loadCollection,
	forgetDoc,
	writeCollection,
	writeDoc,
	insertDoc,
	currentVersion,
	schemaName,
	storeBackend
} from '$lib/server/doc-store';
import { getEdgeCache, edgeGet, edgePut } from '$lib/server/edge-cache';
import { upstashEnabled, putSession, getSession, dropSession } from '$lib/server/upstash';
import { ensureSessionTable } from '$lib/server/session-store';
import { pgEnabled } from '$lib/server/pg';

const STORE_CACHE_KEY = 'https://ch.4kun.top/__store-cache/doc';
const STORE_VERSION_KEY = 'https://ch.4kun.top/__store-cache/version';
const STORE_LAST_KEY = 'https://ch.4kun.top/__store-cache/doc/last';

/**
 * One cache namespace per document.
 *
 * `cloudhub` and `reanime` both answer at `state/main`. A tool or a preview
 * deployment pointed at the other schema would otherwise write its version under
 * the live key, and the live isolates would compare against a number that belongs
 * to a different document.
 */
const scopedKey = (key: string): string => `${key}/${encodeURIComponent(schemaName())}`;

export type Role = 'User' | 'Mod' | 'Admin';

export interface Settings {
	/** Prefer the English dub. The device key `project_r_prefs.defaultLang` holds
	 *  the same answer as a language string; the account keeps the boolean. */
	defaultLang: boolean;
	skipIntro: boolean;
	skipOutro: boolean;
	autoNext: boolean;
	autoPlay: boolean;
	showComments: boolean;
	publicWatchlist: boolean;
	syncPercentage: number;
	notifLang: 'all' | 'sub' | 'dub';
	notifFolders: string[];
	hideWatching: boolean;
	watchingVisibility: 'public' | 'friends' | 'private';
	watchlistVisibility: 'public' | 'friends' | 'private';
	notifFriends: boolean;
	notifNews: boolean;
	friendActivity: boolean;
}

/** Tracker connections live beside the settings, not inside them. */
export interface SyncState {
	service: 'anilist' | 'mal';
	anilist: boolean;
	mal: boolean;
}

export interface User {
	id: string;
	username: string;
	email: string;
	password: string;
	role: Role;
	created_at: string;
	xp: number;
	level: number;
	selenite: number;
	pfp: string;
	banner: string;
	bio: string;
	display_name?: string;
	website?: string;
	avatarFrame: string;
	nameplate: string;
	profileEffect: string;
	title: string;
	/** Secondary v1 title (title_id_2), shown beside the first. */
	title2?: string;
	/** CloudHub v1 shard score + breakdown, computed by v1's SQL at migration. */
	shards?: {
		total: number;
		minutes?: number;
		episodes?: number;
		comments?: number;
		streak?: number;
		active_days?: number;
	};
	isPrivate: boolean;
	showOnlineStatus: boolean;
	settings: Settings;
	banned?: boolean;
	ban_reason?: string;
	ban_until?: string | null;
	sync?: Partial<SyncState>;
	badges: string[];
	streak: number;
	/** v1 profiles.last_seen, for friend presence. */
	last_seen?: string | null;
	seleniteEarned?: number;
	seleniteSpent?: number;
	last_claim: string | null;
	claimed_quests: string[];
	/** Set when payouts are paused for review; never a ban, and it lapses on its own. */
	trust?: {
		frozen_at?: string;
		frozen_until?: string;
		reason?: string;
		/** When each concurrent-session strike landed, newest last. Pruned to an hour. */
		strikes?: number[];
	};
	email_verified?: boolean;
	verify_token?: string | null;
	verify_expires?: string | null;
	reset_token?: string | null;
	notifyPrefs?: Record<string, string>;
	reset_expires?: string | null;
	rn_class?: string;
	rn_color?: string;
	rn_delay?: string;
	rt_class?: string;
	rt_color?: string;
	rt_delay?: string;
	rt_title?: string;
}

export interface Session {
	token: string;
	user_id: string;
	created_at: string;
}

export interface Progress {
	id: string;
	user_id: string;
	anime_id: string;
	episode_id: string;
	current_time: number;
	duration: number;
	server: string;
	language: 'sub' | 'dub';
	updated_at: string;
}

export type WatchStatus =
	'Watching' | 'Rewatching' | 'Completed' | 'Planning' | 'Paused' | 'Dropped';

export interface WatchlistEntry {
	user_id: string;
	anime_id: string;
	status: WatchStatus;
	/** 0 means unrated; 1-10 otherwise. */
	score: number;
	/** Episodes watched, which the card shows as "12 / 24". */
	progress: number;
	rewatch_count: number;
	notes: string;
	/** Hidden from /@username and the public watchlist endpoint. */
	is_private: boolean;
	added_at: string;
	updated_at: string;
}

export interface Comment {
	id: string;
	target_type: 'anime' | 'episode' | 'post' | 'news';
	target_id: string;
	user_id: string;
	body: string;
	parent_id: string | null;
	likes: number;
	dislikes?: number;
	created_at: string;
	pinned: boolean;
	hidden: boolean;
	spoiler: boolean;
	edited_at?: string;
	/**
	 * Set when the author took the row back after somebody had already answered it.
	 * The row stays so its replies keep a parent to hang from, and reads as a
	 * placeholder: the body is emptied and no action is offered on it.
	 */
	deleted_at?: string;
	/** Author identity for a row imported from upstream, which has no local account. */
	author_snapshot?: {
		username: string;
		avatar?: string;
		frame?: string;
		plate?: string;
		level?: number;
		role?: string;
	};
	/** Upstream comment id, so an import stays idempotent. */
	source_id?: string;
}

export interface Post {
	id: string;
	title: string;
	content: string;
	category: string;
	category_id: number;
	flair: string;
	user_id: string;
	votes: number;
	comments: number;
	views: number;
	created_at: string;
	pinned: boolean;
	locked: boolean;
	spoiler: boolean;
	edited_at?: string;
	slug: string;
	content_html?: string;
	media?: { type: 'image' | 'video'; url: string; alt?: string }[];
	anime?: {
		id: number;
		slug: string;
		title: string;
		cover: string;
		year?: number;
		genres?: string[];
	} | null;
}

/** One person's up- or downvote on a post or comment. The row is the truth;
 *  the counter on the target is kept in step with it. */
export interface Vote {
	user_id: string;
	target_type: 'post' | 'comment';
	target_id: string;
	direction: 1 | -1;
	at: string;
}

export interface Notification {
	id: string;
	user_id: string;
	folder: 'anime' | 'community' | 'friends' | 'system';
	/** Watchlist folder an episode alert came from; Preferences filters on it. */
	list_folder?: string;
	title: string;
	body: string;
	href: string;
	created_at: string;
	read: boolean;
	image?: string | null;
	/** Who caused the notification, when a person did (friend requests, replies). */
	actor_id?: string | null;
}

export interface Friendship {
	id: string;
	from_id: string;
	to_id: string;
	status: 'pending' | 'accepted' | 'blocked';
	created_at: string;
}

export interface Message {
	id: string;
	conversation_id: string;
	from_id: string;
	to_id: string;
	body: string;
	created_at: string;
	read: boolean;
}

export interface Room {
	id: string;
	slug: string;
	name: string;
	host_id: string;
	anime_id: string;
	episode_id: string;
	is_public: boolean;
	password: string | null;
	participants: number;
	created_at: string;
	status?: 'live' | 'waiting' | 'ended';
	duration?: number;
	host_name?: string;
	/** Host-only playback: guests can chat and watch, not seek. */
	locked?: boolean;
	/** `private` rooms need the password; `unlisted` rooms stay out of the lobby. */
	visibility?: 'public' | 'unlisted' | 'private';
	/** Whether a guest may drive playback when the host has stepped away. */
	allow_guest_control?: boolean;
	/** Advance to the next queued episode when one ends. */
	auto_next?: boolean;
	/** The server row the room watches, so everyone reads the same feed. */
	server_id?: string;
	/** Sub or dub, chosen by the host. */
	lang?: 'sub' | 'dub';
	ended_at?: string | null;
	description?: string;
}

/**
 * Who is sitting in a watch party. Presence is a row per member rather than a
 * list on the room so that join and leave are single-collection writes: a room
 * with a dozen people polling would otherwise rewrite the whole document.
 */
export interface RoomMember {
	slug: string;
	user_id: string;
	at: string;
	/** Set once the viewer has supplied a private room's password. */
	granted?: boolean;
}

/**
 * The host's playback, as everyone else should see it. `updated_at` is what makes
 * the position meaningful: a paused room keeps `position`, a playing room is
 * `position` plus the time since.
 */
export interface RoomPlayback {
	slug: string;
	position: number;
	playing: boolean;
	updated_at: string;
	updated_by: string;
}

export interface RoomChat {
	slug: string;
	id: string;
	user_id: string;
	body: string;
	at: string;
}

/** The next episode a room will roll into, in the order the host queued it. */
export interface RoomQueueItem {
	slug: string;
	id: string;
	anime_id: string;
	episode_id: string;
	added_by: string;
	at: string;
}

/** A reaction is a burst, not a message: it lives for a few seconds on screen. */
export interface RoomReaction {
	slug: string;
	id: string;
	user_id: string;
	emoji: string;
	at: string;
}

export interface Ticket {
	id: string;
	user_id: string;
	subject: string;
	category: string;
	status: 'open' | 'answered' | 'closed';
	created_at: string;
	messages: { from: 'user' | 'staff'; body: string; at: string }[];
}

export interface ChatEntry {
	id: string;
	seq: number;
	name: string;
	username: string;
	color: string;
	text: string;
	at: number;
}

export interface AnimeList {
	id: string;
	user_id: string;
	name: string;
	is_public: boolean;
	anime_ids: string[];
	created_at: string;
}

export interface RequestRow {
	id: string;
	user_id: string;
	/** Catalogue slug, which is what the preview page and the pool link to. */
	anime_id?: string;
	anilist_id: number;
	title: string;
	cover?: string;
	format?: string;
	year?: number;
	status: 'PENDING' | 'SOLVED' | 'APPROVED' | 'DISMISSED';
	created_at: string;
	solved_at?: string;
	/** When an admin closed the request by hand, and which way they closed it. */
	settled_at?: string;
}

/**
 * Operator-editable announcement strip on the home page. Ships disabled and
 * empty: an installation only shows a notice once an admin writes one.
 */
export interface SiteNotice {
	enabled: boolean;
	dismissible: boolean;
	eyebrow: string;
	text: string;
	href: string;
	ctaLabel: string;
	ctaHref: string;
}

export interface SiteSettings {
	notice: SiteNotice;
	/**
	 * Who may register. Absent means "fall back to SIGNUP_CODE", which is how a
	 * store written before this setting behaves; storing `open` overrides the
	 * environment so registration reopens without a redeploy.
	 */
	registration?: { mode: 'open' | 'invite'; code?: string };
	/** One-shot data fixes already applied to this document, keyed by name. */
	migrations?: Record<string, number>;
}

export interface DB {
	/** Operator settings for the deployment itself, not per-user preferences. */
	site: SiteSettings;
	users: User[];
	sessions: Session[];
	progress: Progress[];
	watchlist: WatchlistEntry[];
	comments: Comment[];
	posts: Post[];
	notifications: Notification[];
	chat: ChatEntry[];
	friendships: Friendship[];
	follows?: { follower_id: string; following_id: string; at: string }[];
	favorites?: {
		user_id: string;
		anilist_id: number;
		title: string;
		cover: string;
		position: number;
		at: string;
	}[];
	votes: Vote[];
	messages: Message[];
	rooms: Room[];
	room_members: RoomMember[];
	room_playback: RoomPlayback[];
	room_chat: RoomChat[];
	room_queue: RoomQueueItem[];
	room_reactions: RoomReaction[];
	tickets: Ticket[];
	requests: RequestRow[];
	shop_claims: { user_id: string; item_id: string; at: string }[];
	level_events: { user_id: string; level: number; title: string; at: string }[];
	lists: AnimeList[];
	invites: InviteRow[];
	/** Storefront stock, written from the admin page. Empty on a fresh install. */
	shop: ShopRow[];
	/** Editable quest board; seeded from the shipped defaults on first boot. */
	quests: QuestRow[];
	/** Playable episode sources the operator is allowed to serve. */
	media: MediaRow[];
	/** Read counters for news articles, keyed by slug. */
	news_views: NewsViewRow[];
	/** The parsed news feed, shared by every instance so a cold one reads it
	 *  instead of racing the publishers and answering an empty list. */
	news_cache?: NewsCacheRow[];
	/** Open chess seats in The Hall, and every board that has been played. */
	chess_tables?: import('./chess').ChessTable[];
	chess_games?: import('./chess').ChessGame[];
	/** Every XP award, paid or refused; the history feed reads this. */
	xp_awards?: import('./xp-award').AwardRow[];
	/** Every Selenite payment, paid or refused. */
	aura_awards?: import('./aura').AuraRow[];
	/** Signed watch leases and the seconds accounted against them. */
	watch_sessions?: import('./watch-guard').WatchSession[];
}

export interface NewsViewRow {
	id: string;
	views: number;
}

export interface NewsCacheRow {
	id: string;
	at: number;
	items: Record<string, unknown>[];
}

/**
 * One episode source. `url` is an HLS manifest or an MP4 the operator controls;
 * the watch page plays it directly, never through a third-party scraper.
 */
export interface MediaRow {
	id: string;
	anime_id: string;
	episode: number;
	lang: 'sub' | 'dub';
	kind: 'hls' | 'mp4';
	url: string;
	label: string;
	provider: string;
	subtitles: { label: string; lang: string; url: string; default: boolean }[];
	added_at: string;
	added_by: string;
}

export interface ShopRow {
	id: string;
	type: 'frame' | 'nameplate' | 'profile_effect' | 'boost';
	name: string;
	description: string;
	price: number;
	rarity?: 'common' | 'rare' | 'legendary' | 'mythic' | 'ultra_mythic';
	seasonId?: string;
}

export interface QuestRow {
	id: string;
	title: string;
	description: string;
	goal: number;
	reward: number;
	kind: 'daily' | 'weekly';
}

/** One row per member: their code, and who joined with it. */
export interface InviteRow {
	code: string;
	user_id: string;
	created_at: string;
	uses: { user_id: string; at: string }[];
}

/**
 * Read from the environment on every call rather than once at import: a runner
 * that keeps this module alive across test files would otherwise pin the first
 * file's directory, and two suites would end up writing one document.
 */
const resolveDataDir = (): string =>
	process.env.REANIME_DATA_DIR ??
	join(
		process.env.VERCEL ? '/tmp' : process.cwd(),
		process.env.VERCEL ? 'reanime' : 'data/runtime'
	);

/** Writable state directory, shared by every runtime cache we keep. */
export const dataDir = (): string => resolveDataDir();

const dbFile = (): string => join(resolveDataDir(), 'db.json');

export const hashPassword = (password: string): string => {
	const salt = randomBytes(16).toString('hex');
	return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
};

export const isLegacyPasswordHash = (stored: string): boolean => /^\$2[aby]\$/.test(stored);

export const verifyPassword = (password: string, stored: string): boolean => {
	// CloudHub v1 used Supabase Auth bcrypt hashes. Keep those verifiable for the
	// migration window; login rewrites the hash to the local scrypt format.
	if (isLegacyPasswordHash(stored)) return compareSync(password, stored);
	const [salt, hash] = stored.split(':');
	if (!salt || !hash) return false;
	const candidate = scryptSync(password, salt, 32);
	const expected = Buffer.from(hash, 'hex');
	return candidate.length === expected.length && timingSafeEqual(candidate, expected);
};

export const uid = (bytes = 10): string => randomBytes(bytes).toString('hex');

/**
 * A settings PATCH only carries the preferences the settings screen exposes, so
 * anything else in the body is dropped rather than merged into the account.
 */
export const mergeSettings = (current: Partial<Settings> | undefined, patch: unknown): Settings => {
	const base = { ...defaultSettings(), ...(current ?? {}) } as Record<string, unknown>;
	const incoming = (patch && typeof patch === 'object' ? patch : {}) as Record<string, unknown>;
	for (const [key, value] of Object.entries(incoming)) {
		if (!(key in base)) continue;
		if (typeof value !== typeof base[key]) continue;
		if (Array.isArray(base[key]) !== Array.isArray(value)) continue;
		base[key] = value;
	}
	return base as unknown as Settings;
};

// Measured from an untouched signed-in account on the reference: playback
// defaults are on (dub, skip intro/outro, auto next), the watchlist starts
// private while the "now watching" line starts public, and friend activity is
// on. A guest sees every playback toggle off, because those are per device.
export const defaultSettings = (): Settings => ({
	defaultLang: true,
	skipIntro: true,
	skipOutro: true,
	autoNext: true,
	autoPlay: false,
	showComments: false,
	publicWatchlist: false,
	syncPercentage: 80,
	notifLang: 'all',
	notifFolders: ['PAUSED', 'PLANNING', 'WATCHING'],
	hideWatching: false,
	watchingVisibility: 'public',
	watchlistVisibility: 'private',
	notifFriends: true,
	notifNews: true,
	friendActivity: true
});

/**
 * A response carries only the keys the live API returns, so a row that still
 * holds device-era extras (zoom, xmasTheme, tracker flags) is trimmed on read.
 */
export const projectSettings = (settings: Partial<Settings> | undefined): Settings => {
	const merged = { ...defaultSettings(), ...(settings ?? {}) };
	return Object.fromEntries(SETTINGS_KEYS.map((key) => [key, merged[key]])) as unknown as Settings;
};

export const SETTINGS_KEYS = [
	'defaultLang',
	'skipIntro',
	'skipOutro',
	'autoNext',
	'autoPlay',
	'showComments',
	'publicWatchlist',
	'syncPercentage',
	'notifLang',
	'notifFolders',
	'hideWatching',
	'watchingVisibility',
	'watchlistVisibility',
	'notifFriends',
	'notifNews',
	'friendActivity'
] as const;

/**
 * CloudHub v1 XP curve, verbatim: cost(L) = 1000 + 5*L^2, summed from level 2 to
 * the level reached, capped at 80 (948,395 XP to Legend). `xpForLevel(level)` is
 * the XP one level costs (level -> level+1); `levelFromXp` walks the cumulative
 * curve and reports the XP still needed inside the current level.
 */
export const MAX_LEVEL = 80;
export const XP_DISPLAY_SCALE = 1;

export const xpForLevel = (level: number): number =>
	level >= MAX_LEVEL ? 0 : 1000 + 5 * (level + 1) * (level + 1);

export const levelFromXp = (xp: number): { level: number; into: number; need: number } => {
	let level = 1;
	let remaining = Math.max(0, xp);
	while (level < MAX_LEVEL) {
		const cost = xpForLevel(level);
		if (remaining < cost) break;
		remaining -= cost;
		level += 1;
	}
	return { level, into: remaining, need: xpForLevel(level) };
};

/** The bar the profile renders is capped at 9,999,999 displayed XP. */
export const MAX_XP = 948_395;

/** Total XP needed to stand at the level cap, i.e. what level 100 costs. */
export const XP_TO_LEVEL_CAP = Array.from({ length: MAX_LEVEL - 1 }, (_, index) =>
	xpForLevel(index + 1)
).reduce((total, cost) => total + cost, 0);

/** XP earned past the cap is shown on its own, never folded into the bar. */
export const xpPastCap = (xp: number): number => Math.max(0, xp - XP_TO_LEVEL_CAP);

/** Progress fraction of the capped bar, 0 to 1. */
export const xpFraction = (xp: number): number =>
	Math.max(0, Math.min(1, (xp * XP_DISPLAY_SCALE) / MAX_XP));

export const xpIntoLevel = (xp: number): number => {
	const { into } = levelFromXp(xp);
	return into;
};

export const xpDisplay = (xp: number): number => Math.round(xp * XP_DISPLAY_SCALE);

export type Tier = {
	id: string;
	label: string;
	colorHex: string;
};

export const TIERS: Tier[] = [
	{ id: 'basic', label: 'Basic', colorHex: '#9CA3AF' },
	{ id: 'bronze', label: 'Bronze', colorHex: '#B08D57' },
	{ id: 'silver', label: 'Silver', colorHex: '#C7CDD4' },
	{ id: 'gold', label: 'Gold', colorHex: '#D4AF37' },
	{ id: 'platinum', label: 'Platinum', colorHex: '#E5E4E2' },
	{ id: 'emerald', label: 'Emerald', colorHex: '#2FBF71' },
	{ id: 'ruby', label: 'Ruby', colorHex: '#E0115F' },
	{ id: 'diamond', label: 'Diamond', colorHex: '#7DD3FC' },
	{ id: 'legend', label: 'Legend', colorHex: '#F5D061' }
];

export const tierFor = (level: number): Tier => {
	if (level >= 80) return TIERS[8];
	if (level >= 70) return TIERS[7];
	if (level >= 60) return TIERS[6];
	if (level >= 50) return TIERS[5];
	if (level >= 40) return TIERS[4];
	if (level >= 30) return TIERS[3];
	if (level >= 20) return TIERS[2];
	if (level >= 10) return TIERS[1];
	return TIERS[0];
};

export const DEFAULT_SITE: SiteSettings = {
	notice: {
		enabled: false,
		dismissible: true,
		eyebrow: '',
		text: '',
		href: '',
		ctaLabel: '',
		ctaHref: ''
	}
};

function seed(): DB {
	return {
		site: { notice: { ...DEFAULT_SITE.notice } },
		users: [],
		sessions: [],
		progress: [],
		watchlist: [],
		comments: [],
		posts: [],
		notifications: [],
		chat: [],
		friendships: [],
		votes: [],
		messages: [],
		rooms: [],
		room_members: [],
		room_playback: [],
		room_chat: [],
		room_queue: [],
		room_reactions: [],
		tickets: [],
		requests: [],
		shop_claims: [],
		level_events: [],
		invites: [],
		shop: [],
		quests: [],
		media: [],
		news_views: [],
		news_cache: [],
		lists: []
	};
}

let cache: DB | null = null;
/** The document as last read from or written to Postgres, which is what a diff
 *  is measured against. */
let base: DB | null = null;
/** Set when hydrate() had to promote an account, so the change is written back. */
let promoted = false;
let cacheStamp = 0;
let pgVersion = 0;
/**
 * Egress guardrail: reading the whole document from Postgres is the site's
 * dominant Supabase egress, and the version moves on almost every write.
 * Cap full-document pulls per isolate (shared across sync paths) instead of
 * trusting every caller to ask rarely. 60s keeps chat/notifications usable
 * across isolates while cutting pulls by orders of magnitude.
 */
let lastDocPullAt = 0;
const DOC_PULL_MIN_INTERVAL = 60_000;
const docPullDue = (): boolean => Date.now() - lastDocPullAt >= DOC_PULL_MIN_INTERVAL;
let pending: Promise<void> | null = null;
let dirty = false;
let retryDelay = 0;
let urgentWrite = false;
let lastInlineWrite = 0;
const INLINE_WRITE_INTERVAL = 1000;

/** Set per request: a person's own action must be durable before its response. */
export const setUrgentWrite = (on: boolean): void => {
	urgentWrite = on;
};

// Workers cancel a request's I/O once it has answered, so a write that is still
// in flight there never settles. Each request persists its own snapshot inline
// instead of awaiting a promise another request started.
let inlineWrites = false;
export const setInlineWrites = (on: boolean): void => {
	inlineWrites = on;
};
let initialised = false;
let lastRefresh = 0;

/**
 * Whether the cached copy can stand in for the whole document on a write.
 *
 * It can after a full pull or a full write. It cannot after a partial write:
 * that send advances the version without re-reading the collections it did not
 * touch, so this isolate now holds a *current version* over a *stale document*.
 * A whole-document write from that state carries the older copy of every other
 * collection, passes the version check, and erases whatever another isolate
 * added to them in the meantime — which is how members' watchlists, watch
 * history and shop claims disappeared while their accounts and balances stayed.
 * The version check alone cannot catch it, because the version really is ours.
 */
let wholeDocCurrent = false;
/** Read by tests: a partial write must leave this false. */
export const storeWholeDocCurrent = (): boolean => wholeDocCurrent;

/**
 * The optimistic branch writes this isolate's cached copy over the committed
 * document, so it may only run when that copy *is* the whole document and the
 * version that goes in the `where` clause belongs to it.
 */
export const mayWriteOptimistically = (hasCache: boolean, version: number, whole: boolean): boolean =>
        hasCache && version > 0 && whole;

/**
 * Rows written before the watchlist grew notes/progress/visibility only carry
 * status and score; fill the rest so every reader can rely on the full shape.
 */
function hydrate(doc: DB): DB {
	if (!doc.news_views) doc.news_views = [];
	if (!Array.isArray(doc.news_cache)) doc.news_cache = [];
	const migrations = (doc.site.migrations ??= {});
	// A document with members but no admin is unreachable: nobody can open the
	// shop, quests or site settings. The oldest account takes the role.
	if (doc.users?.length && !doc.users.some((u) => u.role === 'Admin')) {
		const oldest = [...doc.users].sort((a, b) =>
			String(a.created_at ?? '').localeCompare(String(b.created_at ?? ''))
		)[0];
		if (oldest) {
			oldest.role = 'Admin';
			promoted = true;
		}
	}
	doc.watchlist = (doc.watchlist ?? []).map((row) => ({
		...row,
		progress: row.progress ?? 0,
		rewatch_count: row.rewatch_count ?? 0,
		notes: row.notes ?? '',
		is_private: row.is_private ?? false,
		updated_at: row.updated_at ?? row.added_at
	}));
	// Keep every site setting; rebuilding the object from `notice` alone silently
	// dropped the ones added after it (registration) on every db() call.
	doc.site = { ...doc.site, notice: { ...DEFAULT_SITE.notice, ...(doc.site?.notice ?? {}) } };
	if (!Array.isArray(doc.lists)) doc.lists = [];
	if (!Array.isArray(doc.media)) doc.media = [];
	if (!Array.isArray(doc.invites)) doc.invites = [];
	if (!Array.isArray(doc.quests)) doc.quests = [];
	if (!Array.isArray(doc.shop)) doc.shop = [];
	return pruneDoc(doc);
}

// Sync scripts rewrite the db file out of process; reload when the file is newer.
export function db(): DB {
	if (cache && storeEnabled()) {
		if (!cache.chat) cache.chat = [];
		const doc = hydrate(cache);
		if (promoted) {
			promoted = false;
			save();
		}
		return doc;
	}
	// Workers have no filesystem; the document lives in Postgres there.
	try {
		mkdirSync(resolveDataDir(), { recursive: true });
	} catch {
		// The store is on but nothing has loaded yet: this request gets a throwaway
		// seed so the page can paint, and the next request retries. Keeping the seed
		// in `cache` made the isolate look hydrated, so one failed load turned into a
		// site with no members until the worker recycled.
		if (storeEnabled()) {
			const placeholder = seed();
			if (!placeholder.chat) placeholder.chat = [];
			return placeholder;
		}
		cache ??= seed();
		wholeDocCurrent = true;
		return cache;
	}
	const file = dbFile();
	const present = existsSync(file);
	const stamp = present ? statSync(file).mtimeMs : 0;
	if (cache && stamp <= cacheStamp) return cache;
	const fresh = present ? hydrate(JSON.parse(readFileSync(file, 'utf8')) as DB) : seed();
	if (!present) writeFileSync(file, JSON.stringify(fresh, null, 1));
	if (cache) mergeInPlace(cache, fresh);
	else cache = fresh;
	wholeDocCurrent = true;
	cacheStamp = existsSync(file) ? statSync(file).mtimeMs : Date.now();
	return cache;
}

/**
 * Fold a freshly read document into the live one, in place.
 *
 * Handlers take `db()` and then `await` the request body, so a reference can be
 * held across an await. Replacing the object on reload left those holders writing
 * into an orphan that `save()` never serialised: a signup's session vanished on the
 * next request and the page answered 401 while the cookie was still valid.
 */
function mergeInPlace(live: DB, fresh: DB): void {
	const target = live as unknown as Record<string, unknown>;
	for (const key of Object.keys(fresh) as (keyof DB)[]) {
		target[key as string] = fresh[key];
	}
}

/**
 * Load the document from Postgres once per process, seeding the row from
 * db.json (or the built-in seed) the first time. No-op without DATABASE_URL.
 */
export const storeReady = (): boolean => Boolean(cache);

/**
 * Which document this isolate is serving, and how big it is.
 *
 * A deploy once pointed production at the wrong schema and nothing in the health
 * answer said so: the probe reported `UP`, and the member list it served was a
 * copy frozen weeks earlier. These two numbers make that visible from outside.
 */
export const storeVersion = (): number => pgVersion;
export const storeBytes = (): number => (cache ? JSON.stringify(cache).length : 0);

/**
 * Serves the colo copy of the last document that loaded, for a cold isolate that
 * cannot reach Postgres. Without it the request waits out the platform budget and
 * paints an empty page; the copy is minutes old at worst.
 */
export async function recoverFromEdge(): Promise<boolean> {
	// Only for Postgres: Redis is one round trip, so a colo copy can only be
	// older than the document it would stand in for.
	if (storeBackend() === 'redis') return false;
	const edge = getEdgeCache();
	if (!edge) return false;
	try {
		const last = await edge.match(scopedKey(STORE_LAST_KEY));
		if (!last) return false;
		const stored = (await last.json()) as { doc: DB; version: number };
		cache = stored.doc;
		pgVersion = stored.version;
		hydrated = true;
		console.warn('[db] serving the cached document after a failed load');
		return true;
	} catch {
		return false;
	}
}

// A flag, not the promise: on Workers a promise started by one request can never
// settle in another, and awaiting it here failed the whole call.
let initialising = false;
/** Set only when `cache` came out of the store, never from a placeholder. */
let hydrated = false;
/** Why the last load failed, for `/api/v1/health?store=1`. Sanitised. */
let initFailure: string | null = null;
let initAttempts = 0;
let nextInitAt = 0;
/** Set once the document (or the decision not to have one) is in memory. */
let loaded = false;

/**
 * Single-flight wrapper: requests that arrive during a cold start share one load
 * instead of each racing a null store, and a failed load falls back to the colo
 * copy rather than leaving the isolate empty.
 */
/**
 * Drops comments that were carried in from the reference rather than written here.
 *
 * An imported row names its author in a snapshot and has no local account behind it,
 * so the words are not this site's own. They are removed once per isolate and the
 * cleaned collection is written back, which makes every later read smaller.
 */
async function purgeUnattributedComments(doc: DB, version: number): Promise<number> {
	const rows = (doc.comments ?? []) as { user_id?: string }[];
	const kept = attributedOnly(rows);
	if (kept.length === rows.length) return version;
	(doc as { comments: unknown }).comments = kept;
	console.log(`[db] dropped ${rows.length - kept.length} unattributed comments`);
	return (await writeCollection('comments', kept, version).catch(() => null)) ?? version;
}

let purged = false;

async function purgeOnce(): Promise<void> {
	if (purged || !cache) return;
	purged = true;
	try {
		const before = pgVersion;
		pgVersion = await purgeUnattributedComments(cache, pgVersion);
		if (pgVersion !== before) {
			// Colo copies still hold the rows that were just dropped.
			const edge = getEdgeCache();
			if (edge) {
				await edge.delete(scopedKey(STORE_CACHE_KEY)).catch(() => {});
				await edge.delete(scopedKey(STORE_LAST_KEY)).catch(() => {});
			}
		}
	} catch (err) {
		console.error('[db] purge failed:', (err as Error).message);
	}
}

export async function initStore(): Promise<void> {
	if (loaded) return;
	// A load that just failed leaves a timestamp here: a site under load should retry the
	// database, not queue one attempt per request on top of a store that is down.
	if (Date.now() < nextInitAt) return;
	if (initialising) {
		// Another request is mid-init. Wait for its result on this request's own clock;
		// if it dies, run the init here rather than wait for a promise that cannot settle.
		const until = Date.now() + 1_500;
		while (initialising && !loaded && Date.now() < until) {
			await new Promise((resolve) => setTimeout(resolve, 25));
		}
		if (loaded) return;
	}
	initialising = true;
	initAttempts += 1;
	try {
		await initStoreOnce();
		await purgeOnce();
	} catch (err) {
		const message = describeStoreError(err);
		initFailure = message;
		nextInitAt = Date.now() + 1_000;
		console.error('[db] init failed:', message);
		const recovered = await recoverFromEdge();
		// Whatever happens the attempt is over: `initialised` gates `loadStoreDocument`, and
		// leaving it set meant a single failure was never retried, cached copy or not.
		initialised = false;
		if (recovered) nextInitAt = 0;
	} finally {
		initialising = false;
	}
}

/**
 * A store error as it is safe to publish: the driver's message can name the pooler
 * host and the database user, so everything but the code and first line goes.
 */
function describeStoreError(err: unknown): string {
	const e = err as { code?: string; message?: string; cause?: { message?: string } };
	const raw = e?.message ?? e?.cause?.message ?? String(err);
	const first = raw.split('\n')[0].slice(0, 160);
	const redacted = first
		.replace(/postgres(ql)?:\/\/[^\s]+/gi, 'postgres://…')
		.replace(/@[^\s/]+/g, '@…');
	return e?.code ? `${e.code}: ${redacted}` : redacted;
}

/** What the store is doing, for `/api/v1/health?store=1`. */
export const storeDiagnostics = () => ({
	hydrated,
	initialised,
	attempts: initAttempts,
	failure: initFailure
});

/**
 * Schema this deployment needs beyond the document, ensured once per isolate.
 *
 * `ensureSchema` only runs when the document row is missing, so the day a table was
 * added to that statement the live database never got it: the state row was already
 * there and the sessions table was not, which left every sign-in's durable write
 * failing against a relation that did not exist. Bootstrapping therefore follows the
 * document load, not the document's absence.
 */
let schemaChecked = false;

async function ensureStoreSchema(): Promise<void> {
	if (schemaChecked || !pgEnabled()) return;
	schemaChecked = true;
	try {
		await ensureSessionTable();
	} catch (err) {
		schemaChecked = false;
		console.error('[db] session schema check failed:', (err as Error).message);
	}
}

async function initStoreOnce(): Promise<void> {
	try {
		await loadStoreDocument();
		if (hydrated) void ensureStoreSchema();
	} finally {
		// A seed left by a failed load is not a document: keeping `loaded` for it meant
		// the isolate never tried Postgres again.
		loaded = hydrated || !storeEnabled();
	}
}

async function loadStoreDocument(): Promise<void> {
	if (initialised) return;
	initialised = true;
	if (!storeEnabled()) return;
	lastInit = Date.now();
	// Schema DDL is only needed the first time the database is used; a cold isolate
	// that finds the table already there spends its one round trip on the document.
	// The document is large enough that a cold isolate waiting on Postgres shows up
	// as a ten-second first paint, so the colo cache is asked first and Postgres only
	// has to answer when that copy is missing.
	const edge = storeBackend() === 'redis' ? null : getEdgeCache();
	if (edge) {
		try {
			const hit =
				(await edge.match(scopedKey(STORE_CACHE_KEY))) ??
				(await edge.match(scopedKey(STORE_LAST_KEY)));
			if (hit) {
				const stored = (await hit.json()) as { doc: DB; version: number };
				cache = stored.doc;
				pgVersion = stored.version;
				hydrated = true;
				return;
			}
		} catch {
			/* an empty cache is not an error */
		}
	}
	let row = await loadDoc<DB>().catch(() => null);
	if (!row) {
		await ensureSchema();
		row = await loadDoc<DB>();
	}
	if (row) {
		cache = row.doc;
		pgVersion = row.version;
		wholeDocCurrent = true;
		hydrated = true;
		initFailure = null;
		if (edge) {
			try {
				const body = JSON.stringify({ doc: cache, version: pgVersion });
				await edge.put(
					scopedKey(STORE_CACHE_KEY),
					new Response(body, {
						headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=300' }
					})
				);
				// A copy that outlives the fresh window: when Postgres stalls, serving a
				// ten-minute-old document beats a ten-second first paint.
				await edge.put(
					scopedKey(STORE_LAST_KEY),
					new Response(body, {
						headers: { 'content-type': 'application/json', 'cache-control': 'public, max-age=600' }
					})
				);
			} catch {
				/* caching is an optimisation */
			}
		}
		return;
	}
	// Postgres is authoritative: a local runtime file is stale state, not a fixture.
	cache = seed();
	if (!cache.chat) cache.chat = [];
	await insertDoc(cache);
	const after = await loadDoc<DB>();
	if (after) {
		cache = after.doc;
		pgVersion = after.version;
		wholeDocCurrent = true;
		hydrated = true;
	}
}

/**
 * Serverless instances each hold a copy of the document, so a request must not
 * act on a stale one. Refreshing per request keeps reads current; the write
 * path merges when another instance committed first, so appends (signups, chat,
 * comments) are never dropped by a lost update.
 */
let lastInit = 0;

/**
 * The version probe is one small row, but it is one round trip on every request
 * that reaches this isolate. Most of them find the same number, so the answer is
 * shared through the colo cache for a few seconds: a reader is at most that far
 * behind, and a caller that needs certainty passes `force`.
 */
/**
 * Counters for the read path. They are what "edge cache hit rate" means here:
 * how often a request was answered from the local copy, from the shared version
 * answer, or by reading the whole document. `/api/v1/health` reports them.
 */
export const storeMetrics = {
	probes: 0,
	probeHits: 0,
	docReads: 0,
	writes: 0,
	/** Writes that sent one collection instead of the whole document. */
	partialWrites: 0,
	/** Bytes a full-document write would have sent for those. */
	partialSavedBytes: 0,
	reset() {
		this.probes = 0;
		this.probeHits = 0;
		this.docReads = 0;
		this.partialWrites = 0;
		this.partialSavedBytes = 0;
		this.writes = 0;
	}
};

const VERSION_TTL = 5;
let probing = false;

async function probeVersion(): Promise<number> {
	const hit = await edgeGet(scopedKey(STORE_VERSION_KEY));
	if (hit) {
		const cached = (await hit.json().catch(() => null)) as { version?: number } | null;
		if (typeof cached?.version === 'number') return cached.version;
	}
	const version = await currentVersion();
	await edgePut(
		scopedKey(STORE_VERSION_KEY),
		new Response(JSON.stringify({ version }), {
			headers: {
				'content-type': 'application/json',
				'cache-control': `public, max-age=${VERSION_TTL}`
			}
		})
	);
	return version;
}

/**
 * Serverless instances each hold a copy of the document, so a request must not
 * act on a stale one. Refreshing per request keeps reads current; the write path
 * merges when another instance committed first, so appends (signups, chat,
 * comments) are never dropped by a lost update.
 *
 * One probe runs at a time per isolate: a page that fans out eight calls used to
 * queue eight identical version queries behind a pool of two connections.
 */
export async function refreshStore(options: { force?: boolean } = {}): Promise<void> {
	// A fresh isolate just read the document; a second read in the same breath only
	// adds a round trip to the first paint.
	if (!options.force && Date.now() - lastInit < 1000) return;
	if (!storeEnabled() || !cache) return;
	// Inline mode has no background write to protect, and skipping the check while
	// dirty left an isolate serving its own stale copy forever.
	if (!inlineWrites && (dirty || pending)) return;
	// Skipped, not awaited: that promise belongs to another request, and on Workers
	// awaiting it here throws. The next request probes again.
	if (probing) return;
	const now = Date.now();
	if (!options.force && now - lastRefresh < 2_000) return;
	lastRefresh = now;
	probing = true;
	void (async () => {
		try {
			// A version probe is one small row; the document is 30 kB. Most requests
			// find the version unchanged and stop here.
			if ((await probeVersion()) <= pgVersion) return;
			if (!options.force && !docPullDue()) return;
			lastDocPullAt = Date.now();
			const row = await loadDoc<DB>();
			// The awaits above are real interleaving points: a handler in this isolate
			// may have started mutating while the read was in flight.
			if (!row) return;
			hydrated = true;
			loaded = true;
			if (!inlineWrites && (dirty || pending)) return;
			if (row.version > pgVersion) {
				adopt(dirty && !remoteWins(cache, row.doc) ? mergeDocs(row.doc, cache) : row.doc);
				// What is committed is the remote copy, so our unsaved rows still diff out.
				base = cloneDoc(row.doc);
				pgVersion = row.version;
				wholeDocCurrent = true;
			}
		} catch (err) {
			initFailure = describeStoreError(err);
			console.error('[db] refresh failed:', initFailure);
		} finally {
			probing = false;
		}
	})();
}

export const COLLECTIONS = [
	'users',
	'sessions',
	'progress',
	'watchlist',
	'comments',
	'posts',
	'notifications',
	'friendships',
	'messages',
	'rooms',
	'tickets',
	'requests',
	'chat',
	'level_events',
	'shop_claims',
	'lists',
	'invites',
	'shop',
	'quests',
	'media',
	'news_views',
	'news_cache',
	'chess_tables',
	'chess_games',
	'watch_sessions'
] as const;

/**
 * Additive merge: the committed row wins for a known identity, our new rows are
 * appended. Identity comes from `rowKey`, not from `id`: a session carries a
 * token, a watchlist entry a user/anime pair, a vote a user/target triple. Matching
 * on `id` dropped all three, so a sign-in made on one isolate vanished the moment
 * another isolate committed — which is what made a comment POST answer 401 while
 * the page still showed the user signed in.
 */
/**
 * A purge is a deletion the additive merge cannot see: a row missing from the
 * remote copy looks exactly like a row this isolate has not written yet, so
 * `mergeDocs` puts it back and the next write commits it. `reset_token` marks the
 * document generation instead — when the remote carries a different token the
 * remote wins outright and unsaved local rows are dropped, which is what an admin
 * purge means.
 */
const resetToken = (doc: DB | null): string =>
	String((doc as unknown as Record<string, unknown> | null)?.reset_token ?? '');

export const remoteWins = (local: DB | null, remote: DB): boolean =>
	Boolean(local) && resetToken(local) !== resetToken(remote);

export function mergeDocs(remote: DB, local: DB): DB {
	const merged = { ...remote } as DB;
	for (const key of collectionNames(remote, local)) {
		const localRows = (local as unknown as Record<string, Record<string, any>[]>)[key];
		if (!Array.isArray(localRows)) continue;
		const remoteRows = (
			(remote as unknown as Record<string, Record<string, any>[]>)[key] ?? []
		).slice();
		const seen = new Set(remoteRows.map((row) => rowKey(key, row)));
		for (const row of localRows) {
			const id = rowKey(key, row);
			if (!seen.has(id)) {
				remoteRows.push(row);
				seen.add(id);
			}
		}
		(merged as unknown as Record<string, unknown>)[key] = remoteRows;
	}
	return merged;
}

/**
 * Row identity inside a collection.
 *
 * Every write used to replace the whole document, and a conflict was resolved by
 * appending only local rows whose `id` the committed copy lacked. Rows with no
 * `id` — sessions, votes, watchlist entries — were therefore dropped on every
 * conflict, and no updated row ever won. Conflicts are constant (chat, presence
 * and notification rows are written continuously), so a vote or a setting change
 * looked like it saved — the document version went up — and then vanished.
 *
 * Rows are now matched by a stable key and the intent is replayed onto whatever
 * another instance committed, so adds, edits and removals all survive.
 */
const ROW_KEY: Record<string, (row: Record<string, any>) => string> = {
	sessions: (r) => String(r.token ?? ''),
	votes: (r) => `${r.user_id}|${r.target_type}|${r.target_id}`,
	watchlist: (r) => `${r.user_id}|${r.anime_id}`,
	progress: (r) => String(r.id ?? `${r.user_id}|${r.anime_id}|${r.episode_id}`),
	news_views: (r) => String(r.id ?? r.slug ?? ''),
	news_cache: (r) => String(r.id ?? ''),
	chess_games: (r) => String(r.id ?? r.table_id ?? ''),
	chess_tables: (r) => String(r.id ?? r.code ?? ''),
	// One claim per user, item and day; the timestamp supplies the day.
	shop_claims: (r) => `${r.user_id}|${r.item_id}|${String(r.at ?? '').slice(0, 10)}`,
	level_events: (r) => `${r.user_id}|${r.level}`,
	invites: (r) => String(r.code ?? r.id ?? ''),
	watch_sessions: (r) => String(r.id ?? `${r.user_id}|${r.anime_id}|${r.episode_id}`)
};

const rowKey = (collection: string, row: Record<string, any>): string => {
	const named = ROW_KEY[collection];
	if (named) return named(row);
	if (row && typeof row.id === 'string' && row.id) return row.id;
	// Add-only rows without an id collapse when identical, which is the
	// cheapest stable answer for append-only collections.
	return JSON.stringify(row, Object.keys(row ?? {}).sort());
};

/** Collections are whatever array-valued keys the document carries, so a new
 *  collection cannot be forgotten here the way `votes` was. */
const collectionNames = (...docs: (DB | null)[]): string[] => {
	const names = new Set<string>(COLLECTIONS);
	for (const doc of docs) {
		if (!doc) continue;
		for (const [key, value] of Object.entries(doc as unknown as Record<string, unknown>)) {
			if (Array.isArray(value)) names.add(key);
		}
	}
	return [...names];
};

export interface Delta {
	collections: Record<string, { upsert: Record<string, any>[]; remove: string[] }>;
	top: Record<string, unknown>;
	empty: boolean;
}

/** What changed between the committed document and ours: per-collection upserts
 *  and removals, plus any non-array top-level value that moved. */
export function diffDoc(base: DB | null, local: DB): Delta {
	const delta: Delta = { collections: {}, top: {}, empty: true };
	if (!base) {
		delta.empty = false;
		for (const name of collectionNames(local)) {
			const rows = (local as unknown as Record<string, any>)[name];
			if (Array.isArray(rows)) delta.collections[name] = { upsert: rows, remove: [] };
		}
		for (const [key, value] of Object.entries(local as unknown as Record<string, unknown>)) {
			if (!Array.isArray(value)) delta.top[key] = value;
		}
		return delta;
	}
	for (const name of collectionNames(base, local)) {
		const before = (base as unknown as Record<string, any>)[name];
		const after = (local as unknown as Record<string, any>)[name];
		if (!Array.isArray(after) && !Array.isArray(before)) continue;
		const oldRows = Array.isArray(before) ? before : [];
		const newRows = Array.isArray(after) ? after : [];
		const oldKeys = new Map(oldRows.map((row: any) => [rowKey(name, row), row]));
		const newKeys = new Set(newRows.map((row: any) => rowKey(name, row)));
		const upsert: Record<string, any>[] = [];
		for (const row of newRows) {
			const key = rowKey(name, row);
			const prev = oldKeys.get(key);
			if (!prev || JSON.stringify(prev) !== JSON.stringify(row)) upsert.push(row);
		}
		const remove = [...oldKeys.keys()].filter((key) => !newKeys.has(key));
		if (upsert.length || remove.length) {
			delta.collections[name] = { upsert, remove };
			delta.empty = false;
		}
	}
	for (const [key, value] of Object.entries(local as unknown as Record<string, unknown>)) {
		if (Array.isArray(value)) continue;
		if (
			JSON.stringify((base as unknown as Record<string, unknown>)[key]) !== JSON.stringify(value)
		) {
			delta.top[key] = value;
			delta.empty = false;
		}
	}
	for (const key of Object.keys(base as unknown as Record<string, unknown>)) {
		if (Array.isArray((local as unknown as Record<string, unknown>)[key])) continue;
		if (!(key in (local as unknown as Record<string, unknown>))) {
			delta.top[key] = undefined;
			delta.empty = false;
		}
	}
	return delta;
}

/** Replays a diff onto the freshly committed document. */
export function applyDelta(remote: DB, delta: Delta): DB {
	const merged = { ...(remote as unknown as Record<string, any>) };
	for (const [name, change] of Object.entries(delta.collections)) {
		const rows: Record<string, any>[] = Array.isArray(merged[name]) ? [...merged[name]] : [];
		const index = new Map(rows.map((row, i) => [rowKey(name, row), i]));
		const removed = new Set(change.remove);
		const kept = rows.filter((row) => {
			const key = rowKey(name, row);
			return !removed.has(key) || change.upsert.some((next) => rowKey(name, next) === key);
		});
		index.clear();
		kept.forEach((row, i) => index.set(rowKey(name, row), i));
		for (const row of change.upsert) {
			const key = rowKey(name, row);
			const at = index.get(key);
			if (at === undefined) {
				index.set(key, kept.length);
				kept.push({ ...row });
			} else {
				kept[at] = { ...row };
			}
		}
		merged[name] = kept;
	}
	for (const [key, value] of Object.entries(delta.top)) {
		if (value === undefined) delete merged[key];
		else merged[key] = value;
	}
	return merged as DB;
}

const cloneDoc = (doc: DB): DB => JSON.parse(JSON.stringify(doc)) as DB;

/**
 * Keeps the synced document inside the limits of its single Postgres row.
 *
 * Expired sessions and old notifications are dead weight that would otherwise be
 * rewritten and shipped to the database on every save. The caps are generous
 * enough that a busy site never notices, and the warning fires long before the
 * row becomes awkward for the pooler.
 */
const MAX_NOTIFICATIONS_PER_USER = 200;
const DOC_WARN_BYTES = 1_000_000;

/** Rows the pruning rules have dropped since this isolate started. */
export const pruneMetrics = { sessions: 0, watchSessions: 0 };

let writeEpoch = 0;

/** Counts `save()` calls, so a caller can tell whether its own request wrote. */
export const writeMark = (): number => writeEpoch;

export function save(): void {
	if (!cache) return;
	writeEpoch++;
	pruneDoc(cache);
	if (storeEnabled() && Buffer.byteLength(JSON.stringify(cache)) > DOC_WARN_BYTES) {
		console.warn(
			`[db] document is ${(Buffer.byteLength(JSON.stringify(cache)) / 1024 / 1024).toFixed(2)} MB`
		);
	}
	if (!storeEnabled()) {
		try {
			const file = dbFile();
			mkdirSync(dirname(file), { recursive: true });
			writeFileSync(file, JSON.stringify(cache, null, 1));
			cacheStamp = statSync(file).mtimeMs;
		} catch {
			// Read-only runtime: the in-memory copy serves this instance.
		}
		return;
	}
	dirty = true;
	if (inlineWrites) return;
	schedule();
}

/**
 * Commits the difference between the last committed document and ours.
 *
 * The delta is captured once and replayed onto whatever is committed, which is
 * what makes a retry safe: another instance's unrelated rows stay, ours land,
 * and an update to a row both of us touched resolves to the newest writer.
 */
/**
 * Collections that only ever grow are trimmed here, not in the handlers: the
 * document is read and written whole, so an audit log nobody prunes becomes the
 * egress bill. User content (posts, comments, lists, messages) is never touched.
 */
const SESSION_KEEP = 8;
const SESSION_MAX_AGE_DAYS = 30;
// The v1 migration carries 6,045 credit rows; pruning at 200/user would erase
// real ledger history on the first v2 write. Keep a migration-sized window.
const AWARD_KEEP = 10_000;
const LEVEL_EVENT_KEEP = 40;

export function pruneDoc(doc: DB): DB {
	const now = Date.now();
	// The cookie lives 30 days, so a row older than that can no longer authenticate
	// anyone; keeping it only grows the document every write has to send.
	const cutoff = now - SESSION_MAX_AGE_DAYS * 86_400_000;

	const byUser = new Map<string, typeof doc.sessions>();
	for (const session of doc.sessions ?? []) {
		const at = Date.parse(session.created_at ?? '') || 0;
		if (at && at < cutoff) {
			pruneMetrics.sessions++;
			continue;
		}
		const list = byUser.get(session.user_id) ?? [];
		list.push(session);
		byUser.set(session.user_id, list);
	}
	const beforeCap = [...byUser.values()].reduce((n, list) => n + list.length, 0);
	doc.sessions = [...byUser.values()].flatMap((list) =>
		list.length <= SESSION_KEEP
			? list
			: [...list]
					.sort((a, b) => Date.parse(b.created_at ?? '') - Date.parse(a.created_at ?? ''))
					.slice(0, SESSION_KEEP)
	);
	pruneMetrics.sessions += beforeCap - doc.sessions.length;

	if (Array.isArray(doc.watch_sessions)) {
		// A session with no heartbeat for two days can never pay out: the lease expired
		// long ago, and a payout needs beats.
		const beforeWatch = doc.watch_sessions.length;
		doc.watch_sessions = doc.watch_sessions.filter((s) => {
			const at = Date.parse(s.last_beat_at ?? s.started_at ?? '');
			return Number.isNaN(at) || now - at < 2 * 86_400_000;
		});
		pruneMetrics.watchSessions += beforeWatch - doc.watch_sessions.length;
	}

	if (Array.isArray(doc.notifications)) {
		// A notification someone has already read and that is a month old is history:
		// it cannot be un-read, and the bell only ever shows the newest page. The
		// per-user cap alone left an idle account's old rows in the document forever,
		// and every write sends the whole document.
		const readCutoff = now - 30 * 86_400_000;
		doc.notifications = doc.notifications.filter((n) => {
			if (!n.read) return true;
			const at = Date.parse(n.created_at ?? '') || 0;
			return !at || at >= readCutoff;
		});
		const perUser = new Map<string, Notification[]>();
		for (const n of doc.notifications) {
			const list = perUser.get(n.user_id) ?? [];
			list.push(n);
			perUser.set(n.user_id, list);
		}
		const kept: Notification[] = [];
		for (const list of perUser.values()) {
			list.sort((a, b) => Date.parse(b.created_at) - Date.parse(a.created_at));
			kept.push(...list.slice(0, MAX_NOTIFICATIONS_PER_USER));
		}
		doc.notifications = kept;
	}

	if (Array.isArray(doc.chat) && doc.chat.length > 30) doc.chat = doc.chat.slice(-30);

	const trimAwards = <T extends { user_id: string }>(rows: T[] | undefined): T[] | undefined => {
		if (!rows || rows.length <= AWARD_KEEP * 4) return rows;
		const counts = new Map<string, number>();
		const kept: T[] = [];
		for (const row of rows) {
			const seen = counts.get(row.user_id) ?? 0;
			if (seen >= AWARD_KEEP) continue;
			counts.set(row.user_id, seen + 1);
			kept.push(row);
		}
		return kept;
	};
	doc.xp_awards = trimAwards(doc.xp_awards);
	doc.aura_awards = trimAwards(doc.aura_awards);

	if (Array.isArray(doc.level_events) && doc.level_events.length > LEVEL_EVENT_KEEP * 4) {
		// Keep each account's newest level-ups, not its first ones: the profile shows
		// recent history, so trimming from the front would hide what people came to see.
		const counts = new Map<string, number>();
		const kept: typeof doc.level_events = [];
		for (let i = doc.level_events.length - 1; i >= 0; i--) {
			const row = doc.level_events[i];
			const seen = counts.get(row.user_id) ?? 0;
			if (seen >= LEVEL_EVENT_KEEP) continue;
			counts.set(row.user_id, seen + 1);
			kept.push(row);
		}
		doc.level_events = kept.reverse();
	}
	return doc;
}

const MAX_WRITE_ATTEMPTS = 6;

/**
 * The document is the unit of storage, so a write has to send all of it. It does
 * not have to *read* all of it first: the common case is that nothing else has
 * committed since this isolate last looked, and the version in the `where`
 * clause already proves that. Reading first cost 31 kB per like.
 */
/**
 * Collections written often enough that sending the whole document for one row
 * is waste. Everything else keeps the full-document path: it is simpler, and the
 * saving only matters where the traffic is.
 */
export const PARTIAL_WRITE_KEYS = new Set([
	'chat',
	'messages',
	'sessions',
	'notifications',
	'votes',
	'progress',
	'watch_sessions',
	'xp_awards',
	'aura_awards',
	'news_views',
	'news_cache',
	'room_members',
	'room_playback',
	'room_chat',
	'room_queue',
	'room_reactions'
]);

/**
 * True when the delta is one collection and no top-level value, and that
 * collection is one the partial path covers.
 */
export function canWritePartial(delta: Delta): boolean {
	const touched = Object.keys(delta.collections);
	return (
		touched.length === 1 &&
		Object.keys(delta.top).length === 0 &&
		PARTIAL_WRITE_KEYS.has(touched[0])
	);
}

async function commit(delta: Delta, origin: DB): Promise<boolean> {
	if (delta.empty) return true;
	for (let attempt = 0; attempt < MAX_WRITE_ATTEMPTS; attempt++) {
		const snapshot = cache;
		if (attempt === 0 && snapshot && mayWriteOptimistically(true, pgVersion, wholeDocCurrent)) {
			const optimistic = pruneDoc(applyDelta(snapshot, delta));
			// A single-collection delta rewrites one key, not the document.
			const touched = Object.keys(delta.collections);
			const narrow =
				touched.length === 1 &&
				Object.keys(delta.top).length === 0 &&
				PARTIAL_WRITE_KEYS.has(touched[0]);
			const written = narrow
				? await writeCollection(touched[0], (optimistic as never)[touched[0]] ?? [], pgVersion)
				: await writeDoc(optimistic, pgVersion);
			storeMetrics.writes++;
			if (written !== null && narrow) {
				storeMetrics.partialWrites++;
				storeMetrics.partialSavedBytes += Math.max(
					0,
					JSON.stringify(optimistic).length -
						JSON.stringify((optimistic as never)[touched[0]] ?? []).length
				);
			}
			if (written !== null) {
				const leftover = diffDoc(origin, snapshot);
				base = cloneDoc(optimistic);
				adopt(applyDelta(optimistic, leftover));
				pgVersion = written;
				// A narrow send rewrote one collection; every other key here is as old
				// as the last pull, so the next whole-document write must read first.
				wholeDocCurrent = !narrow;
				return true;
			}
			// Another instance committed in between: fall through to the read-and-replay.
		}
		// loadDoc memoises for 3s: replaying onto that stale copy loses every
		// attempt to the same conflict. Force a fresh read before replaying.
		forgetDoc();
		const remote = await loadDoc<DB>();
		const source = remote ? remote.doc : cache!;
		const next = pruneDoc(applyDelta(source, delta));
		const key = Object.keys(delta.collections)[0];
		const narrow = Boolean(remote) && canWritePartial(delta);
		const version = remote
			? narrow
				? await writeCollection(key, (next as never)[key] ?? [], remote.version)
				: await writeDoc(next, remote.version)
			: await insertDoc(next);
		if (version !== null) {
			// Anything a handler changed while this write was in flight
			// is not in `next`; re-apply it so it is queued, not lost.
			const leftover = diffDoc(origin, cache!);
			base = cloneDoc(next);
			adopt(applyDelta(next, leftover));
			pgVersion = version;
			wholeDocCurrent = !narrow;
			return true;
		}
		// Someone committed first: reload and replay onto their document.
		await new Promise((r) => setTimeout(r, 15 * (attempt + 1)));
	}
	return false;
}

/** Replaces the live document in place, so a handler holding a reference to it
 *  keeps seeing the current state instead of a detached copy. */
/**
 * The document as another instance committed it, timed now.
 *
 * `loadDoc` memoises for three seconds, which is right for a poll and wrong
 * for a lookup that just answered 404: the row exists, this copy simply has
 * not heard about it yet.
 */
/** The version this isolate holds, so a caller can tell whether it is stale. */
export const localVersion = (): number => pgVersion;

/**
 * Pulls the committed document only when it actually moved.
 *
 * A signed-in request used to read the whole document before rendering, on every
 * page view, to make sure it was not acting on a copy another isolate had moved
 * past. One `select version` answers the same question for a few dozen bytes, and
 * the document is only read when the answer says it changed.
 */
export async function syncIfMoved(): Promise<boolean> {
	if (!storeEnabled() || !cache) return false;
	if (!docPullDue()) return false;
	try {
		const remote = await currentVersion();
		if (!remote || remote === pgVersion) return false;
	} catch (err) {
		console.error('[db] version probe failed:', (err as Error).message);
		return false;
	}
	lastDocPullAt = Date.now();
	await readCommittedNow();
	return true;
}

let lastChatSyncAt = 0;
const CHAT_SYNC_MIN_INTERVAL = 4_000; // narrow reads are a few KB; only fire when the version moved

/**
 * Chat freshness without a whole-document pull: when the committed version
 * moved, read only the chat collection (a few KB) instead of the document,
 * which the 60s pull gate would otherwise hold stale. Falls back to the
 * gated full sync when narrow reads are unavailable.
 */
export async function syncChat(): Promise<void> {
	if (!storeEnabled() || !cache) return;
	const now = Date.now();
	if (now - lastChatSyncAt < CHAT_SYNC_MIN_INTERVAL) return;
	lastChatSyncAt = now;
	try {
		const remote = await currentVersion();
		if (!remote || remote === pgVersion) return;
	} catch {
		return;
	}
	const narrow = await loadCollection('chat').catch(() => null);
	if (!narrow) {
		await syncIfMoved().catch(() => {});
		return;
	}
	const value = (narrow.value ?? []) as DB['chat'];
	// Merge, don't replace: lines this isolate sent but has not committed yet
	// stay local (and remain in the next diff), everything else takes the
	// committed copy. Skipping while dirty left busy isolates stale forever.
	const remoteIds = new Set((value ?? []).map((m) => (m as { id: string }).id));
	const localOnly = (cache.chat ?? []).filter((m) => !remoteIds.has((m as { id: string }).id));
	cache.chat = [...value, ...localOnly]
		.sort(
			(a, b) =>
				((a as { at?: number }).at ?? 0) - ((b as { at?: number }).at ?? 0) ||
				((a as { seq?: number }).seq ?? 0) - ((b as { seq?: number }).seq ?? 0)
		)
		.slice(-30) as DB['chat'];
	if (base) base.chat = JSON.parse(JSON.stringify(value)) as DB['chat'];
}

export async function readCommittedNow(): Promise<DB | null> {
	if (!storeEnabled()) return cache;
	try {
		forgetDoc();
		const row = await loadDoc<DB>();
		if (!row?.doc) return cache;
		adopt(pruneDoc(row.doc));
		base = cloneDoc(row.doc);
		pgVersion = row.version;
		wholeDocCurrent = true;
		lastRefresh = Date.now();
		lastDocPullAt = Date.now();
		return cache;
	} catch (err) {
		console.error('[db] forced read failed:', (err as Error).message);
		return cache;
	}
}

/**
 * Applies a change straight to the committed document.
 *
 * A delete cannot be expressed as "our copy minus a row" while other instances
 * still hold theirs: the merge that keeps their writes also keeps the row we
 * removed. Reading the committed document, changing it and writing it back with
 * its own version is idempotent, so a conflicting writer only costs a retry.
 */
export async function mutateCommitted(change: (doc: DB) => void): Promise<boolean> {
	if (!storeEnabled()) {
		if (!cache) return false;
		change(cache);
		save();
		await flush();
		return true;
	}
	for (let attempt = 0; attempt < 4; attempt++) {
		try {
			forgetDoc();
			const row = await loadDoc<DB>();
			if (!row?.doc) return false;
			const next = pruneDoc(hydrate(cloneDoc(row.doc)));
			change(next);
			const version = await writeDoc(next, row.version);
			if (version === null) continue;
			adopt(next);
			base = cloneDoc(next);
			pgVersion = version;
			dirty = false;
			lastRefresh = Date.now();
			return true;
		} catch (err) {
			console.error('[db] committed change failed:', (err as Error).message);
		}
	}
	return false;
}

function adopt(next: DB): void {
	if (!cache) {
		cache = next;
		return;
	}
	const target = cache as unknown as Record<string, unknown>;
	for (const key of Object.keys(target)) {
		if (!(key in (next as unknown as Record<string, unknown>))) delete target[key];
	}
	Object.assign(target, next);
	cache = hydrate(cache);
}

function schedule(): void {
	if (pending) return;
	pending = (async () => {
		while (dirty) {
			dirty = false;
			const origin = cloneDoc(cache!);
			const delta = diffDoc(base, origin);
			if (delta.empty) continue;
			const committed = await commit(delta, origin);
			if (!committed) {
				console.warn('[db] write conflict: another writer is active');
				dirty = true;
				retryDelay = 250;
				break;
			}
			retryDelay = 0;
		}
	})()
		.catch((err) => {
			dirty = true;
			retryDelay = 250;
			console.error('[db] persist failed:', (err as Error).message);
		})
		.finally(() => {
			pending = null;
			// Re-queue from the finally, never from the body: assigning `pending` after the
			// body has already scheduled again overwrote the live promise with the finished
			// one, so `pending` stayed truthy forever and every flush waited out its deadline.
			if (dirty) setTimeout(schedule, retryDelay);
		});
}

/** Sessions this isolate has already handed to Redis, so a page view is not a write. */
const mirrored = new Set<string>();

/**
 * Copies sessions created moments ago to Redis.
 *
 * Only the last few minutes are considered: older rows are already in Postgres and
 * will be read from there, while a row from this request may never be committed at
 * all if the pooler stalls past the flush deadline. Ten is the most one response
 * waits for, which is more sign-ins than a single request can produce.
 */
async function mirrorSessions(): Promise<void> {
	if (!cache || !upstashEnabled()) return;
	// The mirror exists so another isolate can find a sign-in before Postgres has it.
	// Once the store has pinned itself to Postgres, Redis is known to be out, and a
	// mirror attempt would only add the timeout to every response.
	if (storeBackend() !== 'redis') return;
	const since = Date.now() - 5 * 60_000;
	const fresh = (cache.sessions ?? [])
		.filter((s) => !mirrored.has(s.token) && (Date.parse(s.created_at) || 0) >= since)
		.slice(-10);
	// This runs inside flush(), so it answers to the response's deadline rather than
	// its own: a photo-finish mirror is not worth a slow page.
	const deadline = Date.now() + 800;
	for (const session of fresh) {
		if (Date.now() > deadline) return;
		try {
			await Promise.race([
				putSession(session.token, session.user_id, session.created_at),
				new Promise((_done, fail) => {
					const timer = setTimeout(() => fail(new Error('mirror budget spent')), 800);
					timer.unref?.();
				})
			]);
			mirrored.add(session.token);
		} catch (err) {
			console.warn('[db] session mirror failed:', (err as Error).message);
			return;
		}
	}
}

/**
 * Puts a session this copy of the document does not know back into memory.
 *
 * Another isolate committed the sign-in, or its commit is still queued behind a
 * stalled pooler: Redis has the row and the user it names is already here, so the
 * request can be answered instead of logging the reader out. The row is not marked
 * dirty; the next save of anything at all writes it out with the rest.
 */
export async function restoreSession(sessionToken: string): Promise<boolean> {
	if (!cache || !sessionToken || !upstashEnabled()) return false;
	if (cache.sessions.some((s) => s.token === sessionToken)) return true;
	let row: Awaited<ReturnType<typeof getSession>>;
	try {
		row = await getSession(sessionToken);
	} catch (err) {
		console.warn('[db] session restore failed:', (err as Error).message);
		return false;
	}
	if (!row || !cache.users.some((u) => u.id === row.user_id)) return false;
	if (!cache.sessions.some((s) => s.token === sessionToken)) {
		cache.sessions.push({ token: sessionToken, user_id: row.user_id, created_at: row.created_at });
		mirrored.add(sessionToken);
	}
	return true;
}

/** Signs a session out of both stores, so a later isolate cannot accept the cookie. */
export async function revokeSession(sessionToken: string): Promise<void> {
	if (cache) {
		cache.sessions = cache.sessions.filter((s) => s.token !== sessionToken);
		save();
	}
	mirrored.delete(sessionToken);
	try {
		await dropSession(sessionToken);
	} catch (err) {
		console.warn('[db] session revoke failed:', (err as Error).message);
	}
}

/**
 * Await any scheduled write. Called before a response leaves the server.
 * `force` bypasses the inline 1s batching gate: a write the user just made
 * (chat send, any POST) must land before its response, not on the next
 * request's flush — the gate keys off a module-level flag that concurrent
 * requests overwrite, so it cannot be trusted for read-your-writes.
 */
export async function flush(opts?: { force?: boolean }): Promise<void> {
	await mirrorSessions();
	if (!inlineWrites) {
		// Wait for the write this request caused, not just the one already in flight:
		// reading `pending` once let a response leave before its own change committed.
		if (dirty && !pending) schedule();
		// Bounded: a database that stopped answering must not hold the response open.
		// Polled rather than raced on `pending`: that promise may belong to a request
		// that has already answered, and on Workers awaiting it here throws instead of
		// settling, which failed the whole call.
		const until = Date.now() + 2_500;
		while (pending && Date.now() < until) {
			await new Promise((r) => setTimeout(r, 100));
		}
		// The scheduler can still hold this request's change (it was mid-commit when the
		// wait expired). One direct attempt before the response beats answering 200 for a
		// write that only lands later.
		if (dirty && !pending) {
			dirty = false;
			try {
				const origin = cloneDoc(cache!);
				const delta = diffDoc(base, origin);
				if (!delta.empty) {
					// commit() reports a lost race by returning false, not throwing:
					// stay dirty so the scheduler/next flush retries instead of
					// answering 200 for a write that has not landed.
					const landed = await commit(delta, origin).catch(() => false);
					if (!landed) dirty = true;
				}
			} catch (err) {
				dirty = true;
				console.error('[db] flush failed:', (err as Error).message);
			}
		}
		return;
	}
	if (!dirty || !cache) return;
	// A page view touches counters (views, presence, streaks), and writing the whole
	// document for each one queued every reader behind the previous update. Reads
	// batch to one write a second; anything that is not a GET writes immediately.
	if (!opts?.force && !urgentWrite && Date.now() - lastInlineWrite < INLINE_WRITE_INTERVAL) return;
	// The same narrow write the scheduler uses: a comment, a vote or a progress tick
	// lands as `jsonb_set` on one key, so the statement carries kilobytes instead of
	// the whole document, and a conflicting writer only costs a reload-and-replay.
	if (base) {
		const origin = cloneDoc(cache);
		const delta = diffDoc(base, origin);
		if (delta.empty) {
			dirty = false;
			return;
		}
		dirty = false;
		lastInlineWrite = Date.now();
		// A conflicted commit returns false after its own replay attempts;
		// retry a couple of times (re-diffing, since a concurrent write may
		// have landed ours already) before giving up dirty.
		let landed = false;
		for (let attempt = 0; attempt < 3 && !landed; attempt++) {
			const org = cloneDoc(cache);
			const d = diffDoc(base, org);
			if (d.empty) {
				landed = true;
				break;
			}
			landed = await commit(d, org).catch((err: Error) => {
				console.error('[db] inline commit failed:', err.message);
				return false;
			});
			if (!landed) await new Promise((r) => setTimeout(r, 120));
		}
		if (!landed) dirty = true;
		return;
	}
	dirty = false;
	lastInlineWrite = Date.now();
	let next = await writeDoc(cache, pgVersion);
	if (next === null) {
		// Another instance committed first: merge their rows in and retry once.
		const remote = await loadDoc<DB>();
		if (remote) {
			// A generation change means rows were deleted remotely; merging our copy
			// back would undo that deletion on the next write.
			cache = remoteWins(cache, remote.doc) ? cloneDoc(remote.doc) : mergeDocs(remote.doc, cache);
			pgVersion = remote.version;
			next = await writeDoc(cache, pgVersion);
		}
	}
	if (next === null) {
		dirty = true;
		return;
	}
	pgVersion = next;
	const edge = getEdgeCache();
	if (edge) {
		await edge.delete(scopedKey(STORE_CACHE_KEY)).catch(() => {});
		await edge.delete(scopedKey(STORE_LAST_KEY)).catch(() => {});
	}
}

export function timeAgo(iso: string): string {
	const seconds = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
	const units: [number, string][] = [
		[31536000, 'y'],
		[2592000, 'mo'],
		[604800, 'w'],
		[86400, 'd'],
		[3600, 'h'],
		[60, 'm']
	];
	for (const [secs, label] of units) {
		if (seconds >= secs) return `${Math.floor(seconds / secs)}${label} ago`;
	}
	return `${seconds}s ago`;
}

/** Notifications use the long form ("6 days ago", "1 week ago", "2 months ago"). */
export function timeAgoLong(iso: string): string {
	const seconds = Math.max(1, Math.round((Date.now() - new Date(iso).getTime()) / 1000));
	const units: [number, string][] = [
		[31536000, 'year'],
		[2592000, 'month'],
		[604800, 'week'],
		[86400, 'day'],
		[3600, 'hour'],
		[60, 'minute']
	];
	for (const [secs, label] of units) {
		if (seconds >= secs) {
			const n = Math.floor(seconds / secs);
			return `${n} ${label}${n === 1 ? '' : 's'} ago`;
		}
	}
	return 'just now';
}

/** The signed-in account's own profile, which does include the email. */
export const selfUser = (u: User) => ({
	...publicUser(u),
	email: u.email,
	emailVerified: u.email_verified
});

/** A profile as other people see it; the email stays out of this shape. */
/** An equipped plate is a theme class on the name, and the vendored plate CSS
 *  expects that class on the wrapper, not a colour alone. */
export const plateClass = (plate?: string) => (plate ? `rn-th-${plate}` : '');

/** Neighbouring names should not animate in lockstep, so each member gets a
 *  stable negative delay derived from their name. */
export const plateDelay = (seed?: string) => {
	// Same hash and quantum as the reference: a 32-bit 31-multiplier over the
	// name, mod 160, times 25 ms. The quantum keeps two names from shining in
	// lockstep and is the grid the client re-aligns animations onto later.
	let h = 0;
	for (const ch of seed ?? '') h = (h * 31 + ch.charCodeAt(0)) >>> 0;
	return `-${(h % 160) * 25}ms`;
};

export const ownsCosmetic = (userId: string, itemId?: string | null): boolean => {
	if (!itemId) return false;
	const norm = (id: string) => id.replace(/^(?:plate_|fx_)/, '');
	return (db().shop_claims ?? []).some(
		(c) => c.user_id === userId && norm(c.item_id) === norm(itemId)
	);
};

export const publicUser = (u: User) => {
	const rawPlate = u.nameplate ?? '';
	const rawEffect = u.profileEffect ?? '';
	return {
		id: u.id,
		username: u.username,
		// A member who set a display name expects to see it wherever their name
		// appears; the username is the fallback, not the other way round.
		name: u.display_name || u.username,
		displayName: u.display_name || u.username,
		bio: u.bio,
		pfp: u.pfp,
		avatar: avatarOf(u),
		banner: u.banner,
		avatarFrame: u.avatarFrame,
		nameplate: rawPlate.replace(/^plate_/, ''),
		rn_class: plateClass(rawPlate.replace(/^plate_/, '')),
		rn_delay: plateDelay(u.username),
		profileEffect: rawEffect.replace(/^fx_/, ''),
		profileEffectOptions: null,
		titleSeen: u.title,
		title: u.title,
		title2: u.title2 ?? '',
		shards: u.shards ?? null,
		role: u.role,
		isPrivate: u.isPrivate,
		showOnlineStatus: u.showOnlineStatus,
		timezone: '',
		// Stored fields, not placeholders: the profile form writes the website and
		// reads it back from this shape, so a hardcoded '' made the field look empty
		// after every save.
		website: u.website ?? '',
		joinDate: u.created_at,
		ago: timeAgoLong(u.created_at),
		xp: u.xp,
		level: u.level,
		selenite: u.selenite,
		badges: u.badges
	};
};
