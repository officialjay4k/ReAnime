import { readFileSync, writeFileSync, mkdirSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

export type Role = 'User' | 'Mod' | 'Admin';

export interface Settings {
	defaultLang: boolean;
	preferDub: boolean;
	skipIntro: boolean;
	skipOutro: boolean;
	autoNext: boolean;
	autoPlay: boolean;
    showComments: boolean;
    dimWatched: boolean;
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
	romajiTitles?: boolean;
	zoom?: number;
	xmasTheme?: boolean;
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
	isPrivate: boolean;
	showOnlineStatus: boolean;
	settings: Settings;
	badges: string[];
	streak: number;
	last_claim: string | null;
	claimed_quests: string[];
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

export interface WatchlistEntry {
	user_id: string;
	anime_id: string;
	status: 'Watching' | 'Completed' | 'Planning' | 'Paused' | 'Dropped';
	score: number;
	added_at: string;
}

export interface Comment {
	id: string;
	target_type: 'anime' | 'episode' | 'post' | 'news';
	target_id: string;
	user_id: string;
	body: string;
	parent_id: string | null;
	likes: number;
	created_at: string;
	pinned: boolean;
	hidden: boolean;
	spoiler: boolean;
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
	slug: string;
}

export interface Notification {
	id: string;
	user_id: string;
	folder: 'anime' | 'community' | 'friends' | 'system';
	title: string;
	body: string;
	href: string;
	created_at: string;
	read: boolean;
}

export interface Friendship {
	id: string;
	from_id: string;
	to_id: string;
	status: 'pending' | 'accepted';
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

export interface DB {
	users: User[];
	sessions: Session[];
	progress: Progress[];
	watchlist: WatchlistEntry[];
	comments: Comment[];
	posts: Post[];
	notifications: Notification[];
	friendships: Friendship[];
	messages: Message[];
	rooms: Room[];
	tickets: Ticket[];
	requests: { id: string; user_id: string; title: string; anilist_id: number; status: string; created_at: string }[];
	shop_claims: { user_id: string; item_id: string; at: string }[];
	level_events: { user_id: string; level: number; title: string; at: string }[];
}

const DATA_DIR = process.env.REANIME_DATA_DIR ?? join(process.cwd(), 'data', 'runtime');
const DB_FILE = join(DATA_DIR, 'db.json');

export const hashPassword = (password: string): string => {
	const salt = randomBytes(16).toString('hex');
	return `${salt}:${scryptSync(password, salt, 32).toString('hex')}`;
};

export const verifyPassword = (password: string, stored: string): boolean => {
	const [salt, hash] = stored.split(':');
	if (!salt || !hash) return false;
	const candidate = scryptSync(password, salt, 32);
	const expected = Buffer.from(hash, 'hex');
	return candidate.length === expected.length && timingSafeEqual(candidate, expected);
};

export const uid = (bytes = 10): string => randomBytes(bytes).toString('hex');

export const defaultSettings = (): Settings => ({
	defaultLang: true,
	preferDub: false,
	skipIntro: true,
	skipOutro: true,
	autoNext: true,
	autoPlay: false,
	showComments: true,
	dimWatched: true,
	publicWatchlist: false,
	syncPercentage: 80,
	notifLang: 'all',
	notifFolders: ['PAUSED', 'PLANNING', 'WATCHING'],
	hideWatching: false,
	watchingVisibility: 'public',
	watchlistVisibility: 'private',
	notifFriends: true,
	notifNews: true,
	friendActivity: true,
	romajiTitles: false,
	zoom: 1,
	xmasTheme: false
});

/** XP needed to go from `level` to `level + 1`. */
export const xpForLevel = (level: number): number => 100 + (level - 1) * 45;

export const levelFromXp = (xp: number): { level: number; into: number; need: number } => {
	let level = 1;
	let remaining = xp;
	while (remaining >= xpForLevel(level) && level < 200) {
		remaining -= xpForLevel(level);
		level += 1;
	}
	return { level, into: remaining, need: xpForLevel(level) };
};

function seed(): DB {
	const created_at = new Date('2026-07-28T21:27:03.710Z').toISOString();
	const demo: User = {
		id: '6a691ea7b8c0161bead7',
		username: 'demo',
		email: 'demo@reanime.local',
		password: hashPassword('demo1234'),
		role: 'User',
		created_at,
		xp: 8420,
		level: 1,
		selenite: 1364,
		pfp: '',
		banner: '',
		bio: '',
		avatarFrame: '',
		nameplate: '',
		profileEffect: '',
		title: '',
		isPrivate: false,
		showOnlineStatus: false,
		settings: defaultSettings(),
		badges: ['early_supporter'],
		streak: 0,
		last_claim: null,
		claimed_quests: []
	};
	demo.level = levelFromXp(demo.xp).level;

	const staff: User[] = [
		{
			...demo,
			id: '6a6a1fea81665bfc1d8e',
			username: 'ferrari',
			email: 'ferrari@example.invalid',
			password: hashPassword(uid(12)),
			role: 'Admin',
			xp: 260000,
			level: 80,
			selenite: 6500,
			avatarFrame: 'solar_orbit',
			nameplate: 'momiji',
			title: 'Site Owner',
			badges: ['staff', 'founder']
		},
		{
			...demo,
			id: '6a6a1fea81665bfc1d91',
			username: 'nana',
			email: 'nana@example.invalid',
			password: hashPassword(uid(12)),
			role: 'Mod',
			xp: 94000,
			level: 52,
			selenite: 2200,
			avatarFrame: 'sakura_ring',
			nameplate: 'sakura',
			title: 'Radio host',
			badges: ['staff', 'radio']
		}
	];

	const users = [demo, ...staff];

	const progress: Progress[] = [
		['black-clover-2nd-season-19wqvc', '1', 145.3, 1430, 'HD-2', 'dub'],
		['one-piece-133vx0', '4', 612.7, 1420, 'HD-1', 'sub'],
		['bleach-1civti', '7', 88.2, 1410, 'HD-1', 'sub'],
		['black-clover-1cgr8g', '2', 402.4, 1440, 'HD-2', 'sub']
	].map((row) => ({
		id: uid(),
		user_id: demo.id,
		anime_id: String(row[0]),
		episode_id: String(row[1]),
		current_time: Number(row[2]),
		duration: Number(row[3]),
		server: String(row[4]),
		language: String(row[5]) as 'sub' | 'dub',
		updated_at: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString()
	}));

	const notifications: Notification[] = [

            ...([
                    ['jujutsu-kaisen-1iybib', 'JUJUTSU KAISEN — Episode 47 [SUB]', 'New episode is live in HD-1.', 3],
                    ['kimetsu-no-yaiba-160zjq', 'Demon Slayer — Episode 8 [DUB]', 'Dub track uploaded for episode 8.', 26],
                    ['one-piece-133vx0', 'ONE PIECE — Episode 1139 [SUB]', 'Yesterday\'s simulcast is available again.', 49],
                    ['shingeki-no-kyojin-1cb0ll', 'Attack on Titan — Episode 87 added', 'The final season batch is complete.', 96],
                    ['hunterhunter-2011-13nzfd', 'Hunter x Hunter — Episode 148 restored', 'The finale is back in the catalogue.', 220]
            ] as const).map(([id, title, body, hours]) => ({
                    id: uid(),
                    user_id: demo.id,
                    folder: 'anime' as const,
                    title,
                    body,
                    href: `/watch/${id}`,
                    created_at: new Date(Date.now() - 3600_000 * hours).toISOString(),
                    read: false
            })),

		{
			id: uid(),
			user_id: demo.id,
			folder: 'anime',
			title: 'ONE PIECE — Episode 1140 is out',
			body: 'The newest episode is available in sub and dub.',
			href: '/watch/one-piece-133vx0',
			created_at: new Date(Date.now() - 1000 * 60 * 42).toISOString(),
			read: false
		},
		{
			id: uid(),
			user_id: demo.id,
			folder: 'anime',
			title: 'Black Clover Season 2 — Episode 2 added',
			body: 'Continuing from where you left off.',
			href: '/watch/black-clover-2nd-season-19wqvc',
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 9).toISOString(),
			read: false
		},
		{
			id: uid(),
			user_id: demo.id,
			folder: 'system',
			title: 'Winter 2026 line-up is live',
			body: 'Browse the new season on the schedule page.',
			href: '/schedule',
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 30).toISOString(),
			read: true
		}
	];

	const posts: Post[] = [
		{
			id: uid(),
			title: 'Giveaway 650+ Selenite',
			content:
				'This giveaway is mainly to test out the new tool and to encourage others to use it. Drop a comment with your favourite seasonal and a winner is picked at random on Friday.',
			category: 'General',
			category_id: 1,
			flair: 'Discussion',
			user_id: '6a6a1fea81665bfc1d8e',
			votes: 22,
			comments: 18,
			views: 0,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
			pinned: true,
			locked: false,
			spoiler: false,
			slug: 'giveaway-650-selenite-c15b6e'
		},
		{
			id: uid(),
			title: 'Favourite Anime Opening Song?',
			content:
				'I will start: again by YUI. Curious what everyone else keeps coming back to after all these years.',
			category: 'General',
			category_id: 1,
			flair: 'Question',
			user_id: '6a6a1fea81665bfc1d91',
			votes: 41,
			comments: 63,
			views: 0,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 50).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: 'favourite-anime-opening-song-4a91c2'
		},
		{
			id: uid(),
			title: 'Finally hit lvl80!!',
			content: 'Two years of dailies. Ask me anything about the XP curve.',
			category: 'General',
			category_id: 1,
			flair: 'Milestone',
			user_id: demo.id,
			votes: 15,
			comments: 9,
			views: 0,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 74).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: 'finally-hit-lvl80-7bd4e1'
		}
	];

	const rooms: Room[] = [
		{
			id: uid(),
			slug: 'late-night-shounen',
			name: 'Late night shounen',
			host_id: '6a6a1fea81665bfc1d91',
			anime_id: 'one-piece-xamk74',
			episode_id: '1140',
			is_public: true,
			password: null,
			participants: 4,
			created_at: new Date(Date.now() - 1000 * 60 * 25).toISOString()
		},
		{
			id: uid(),
			slug: 'cozy-slice-of-life',
			name: 'Cozy slice of life',
			host_id: demo.id,
			anime_id: 'bleach-1civti',
			episode_id: '7',
			is_public: true,
			password: null,
			participants: 2,
			created_at: new Date(Date.now() - 1000 * 60 * 90).toISOString()
		}
	];

	return {
		users,
		sessions: [],
		progress,
		watchlist: [],
		comments: [],
		posts,
		notifications,
		friendships: [],
		messages: [],
		rooms,
		tickets: [
			{
				id: uid(),
				user_id: demo.id,
				subject: 'Episode audio out of sync on HD-2',
				category: 'Playback',
				status: 'answered',
				created_at: new Date(Date.now() - 1000 * 60 * 60 * 40).toISOString(),
				messages: [
					{
						from: 'user',
						body: 'Around the 12 minute mark the dub audio drifts.',
						at: new Date(Date.now() - 1000 * 60 * 60 * 40).toISOString()
					},
					{
						from: 'staff',
						body: 'Thanks — re-encoded, please hard refresh.',
						at: new Date(Date.now() - 1000 * 60 * 60 * 36).toISOString()
					}
				]
			}
		],
		requests: [],
		shop_claims: [],
		level_events: []
	};
}

let cache: DB | null = null;

export function db(): DB {
	if (cache) return cache;
	mkdirSync(DATA_DIR, { recursive: true });
	if (existsSync(DB_FILE)) {
		cache = JSON.parse(readFileSync(DB_FILE, 'utf8')) as DB;
	} else {
		cache = seed();
		writeFileSync(DB_FILE, JSON.stringify(cache, null, 1));
	}
	return cache;
}

export function save(): void {
	if (!cache) return;
	mkdirSync(dirname(DB_FILE), { recursive: true });
	writeFileSync(DB_FILE, JSON.stringify(cache, null, 1));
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

export const publicUser = (u: User) => ({
	id: u.id,
	username: u.username,
	name: u.username,
	displayName: u.username,
	email: u.email,
	emailVerified: true,
	bio: u.bio,
	pfp: u.pfp,
	banner: u.banner,
	avatarFrame: u.avatarFrame,
	nameplate: u.nameplate,
	profileEffect: u.profileEffect,
	profileEffectOptions: null,
	titleSeen: u.title,
	role: u.role,
	isPrivate: u.isPrivate,
	showOnlineStatus: u.showOnlineStatus,
	timezone: '',
	website: '',
	joinDate: u.created_at,
	ago: timeAgo(u.created_at),
	xp: u.xp,
	level: u.level,
	selenite: u.selenite,
	badges: u.badges
});
