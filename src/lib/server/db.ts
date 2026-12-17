import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';

import { seedAuthors, seedPosts } from './community-seed';
import { pgEnabled, ensureSchema, loadDoc, writeDoc, insertDoc, currentVersion } from './pg';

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
	seleniteEarned?: number;
	seleniteSpent?: number;
	last_claim: string | null;
	claimed_quests: string[];
	/** Content fixture from the original site, hidden from leaderboards and presence. */
	seed?: boolean;
	email_verified?: boolean;
	verify_token?: string | null;
	verify_expires?: string | null;
	reset_token?: string | null;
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
	content_html?: string;
	media?: { type: 'image' | 'video'; url: string; alt?: string }[];
	anime?: { id: number; slug: string; title: string; cover: string; year?: number; genres?: string[] } | null;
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
        image?: string | null;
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
	status?: 'live' | 'waiting' | 'ended';
	duration?: number;
	host_name?: string;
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

export interface DB {
	users: User[];
	sessions: Session[];
	progress: Progress[];
	watchlist: WatchlistEntry[];
	comments: Comment[];
	posts: Post[];
	notifications: Notification[];
	chat: ChatEntry[];
	friendships: Friendship[];
	messages: Message[];
	rooms: Room[];
	tickets: Ticket[];
	requests: {
id: string;
user_id: string;
title: string;
anilist_id: number;
status: string;
created_at: string;
votes?: number;
cover?: string;
format?: string;
year?: number;
last_at?: string;
requested_by?: string;
}[];
	shop_claims: { user_id: string; item_id: string; at: string }[];
	level_events: { user_id: string; level: number; title: string; at: string }[];
}

const DATA_DIR =
	process.env.CloudHub_DATA_DIR ?? join(process.env.VERCEL ? '/tmp' : process.cwd(), process.env.VERCEL ? 'reanime' : 'data/runtime');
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

	const community: User[] = (
		[
			['6a6a1fea81665bfc1da1', 'sumitweigh', 277900, 91, 'solar_orbit'],
			['6a6a1fea81665bfc1da2', 'adorablehealer', 264300, 89, 'sakura_ring'],
			['6a6a1fea81665bfc1da3', 'mad', 221300, 84, 'neon_grid'],
			['6a6a1fea81665bfc1da4', 'leaderofnados', 210900, 82, 'solar_orbit'],
			['6a6a1fea81665bfc1da5', 'itsallive', 142200, 71, 'sakura_ring'],
			['6a6a1fea81665bfc1da6', 'littlesniff', 98600, 61, 'neon_grid'],
			['6a6a1fea81665bfc1da7', 'sammy', 74300, 52, 'solar_orbit'],
			['6a6a1fea81665bfc1da8', 'kutta', 51200, 43, 'sakura_ring']
		] as const
	).map(([id, username, xp, level, frame]) => ({
		...demo,
		id,
		username,
		email: `${username}@example.invalid`,
		password: hashPassword(uid(12)),
		role: 'User' as const,
		xp,
		level,
		selenite: 400 + level * 12,
		avatarFrame: frame,
		nameplate: '',
		title: '',
		badges: []
	}));

	const postAuthors: User[] = seedAuthors.map((a) => ({
		...demo,
		id: `seed-${a.username.toLowerCase()}`,
		username: a.username,
		display_name: a.display_name,
		email: `${a.username.toLowerCase()}@example.invalid`,
		password: hashPassword(uid(12)),
		role: 'User' as Role,
		xp: a.level * 2600,
		level: a.level,
		selenite: 400 + a.level * 12,
		pfp: a.pfp,
		avatarFrame: a.avatarFrame,
		nameplate: '',
		title: '',
		badges: [],
		rn_class: a.rn_class,
		rn_color: a.rn_color,
		rn_delay: a.rn_delay,
		rt_class: a.rt_class,
		rt_color: a.rt_color,
		rt_delay: a.rt_delay,
		rt_title: a.rt_title
	}));

	const users = [demo, ...staff, ...community, ...postAuthors];
	for (const u of users) u.seed = true;

	const progress: Progress[] = [
		['black-clover-season-2-pj578y', '1', 145.3, 1430.0, 'HD-2', 'dub'],
		['overgeared-vc4j78', '1', 56.6, 1420.0, 'HD-2', 'dub'],
		['your-lie-in-april-g7ced7', '1', 1147.1, 1373.1, 'HD-2', 'dub'],
		['classroom-of-the-elite-t28eaf', '12', 1436.3, 1437.1, 'HD-2', 'dub']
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
                {
                        id: uid(),
                        user_id: demo.id,
                        folder: 'anime',
                        title: 'The Iceblade Sorcerer Shall Rule the World II - [DUB] Now available NOW!',
                        body: '',
                        href: '/watch/the-iceblade-sorcerer-shall-rule-the-world-ii-zk4trr?nid=6b1ade1f666e9bfdc0bb&type=anime',
                        image: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx212503-sXBpRZr96c4e.jpg',
                        created_at: new Date(Date.now() - 3600_000 * 144).toISOString(),
                        read: false
                },
                {
                        id: uid(),
                        user_id: demo.id,
                        folder: 'anime',
                        title: 'The Iceblade Sorcerer Shall Rule the World II - Episode 10 [SUB] Now available NOW!',
                        body: '',
                        href: '/watch/the-iceblade-sorcerer-shall-rule-the-world-ii-zk4trr?ep=10&lang=sub&nid=6b1adc7d08752b4b50ca&type=anime',
                        image: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx212503-sXBpRZr96c4e.jpg',
                        created_at: new Date(Date.now() - 3600_000 * 144).toISOString(),
                        read: false
                },
                {
                        id: uid(),
                        user_id: demo.id,
                        folder: 'anime',
                        title: 'The Iceblade Sorcerer Shall Rule the World II - Episode 9 [SUB] Now available NOW!',
                        body: '',
                        href: '/watch/the-iceblade-sorcerer-shall-rule-the-world-ii-zk4trr?ep=9&lang=sub&nid=6b11a1b42548fbc4da93&type=anime',
                        image: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx212503-sXBpRZr96c4e.jpg',
                        created_at: new Date(Date.now() - 3600_000 * 168).toISOString(),
                        read: false
                },
                {
                        id: uid(),
                        user_id: demo.id,
                        folder: 'anime',
                        title: 'HELL MODE: The Hardcore Gamer Dominates in Another World with Garbage Balancing Season 2 - Episode 13 [DUB] Now available NOW!',
                        body: '',
                        href: '/watch/hell-mode-the-hardcore-gamer-dominates-in-another-world-with-garbage-balancing-season-2-f383t6?ep=13&lang=dub&nid=6ae22d3453f95baccd7c&type=anime',
                        image: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx209983-sFOcKyqMufxb.jpg',
                        created_at: new Date(Date.now() - 3600_000 * 720).toISOString(),
                        read: false
                },
                {
                        id: uid(),
                        user_id: demo.id,
                        folder: 'anime',
                        title: 'HELL MODE: The Hardcore Gamer Dominates in Another World with Garbage Balancing Season 2 - Episode 12 [DUB] Now available NOW!',
                        body: '',
                        href: '/watch/hell-mode-the-hardcore-gamer-dominates-in-another-world-with-garbage-balancing-season-2-f383t6?ep=12&lang=dub&nid=6ad8f88973b2f9ac66c5&type=anime',
                        image: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx209983-sFOcKyqMufxb.jpg',
                        created_at: new Date(Date.now() - 3600_000 * 720).toISOString(),
                        read: false
                },
                {
                        id: uid(),
                        user_id: demo.id,
                        folder: 'anime',
                        title: 'HELL MODE: The Hardcore Gamer Dominates in Another World with Garbage Balancing Season 2 - Episode 11 [DUB] Now available NOW!',
                        body: '',
                        href: '/watch/hell-mode-the-hardcore-gamer-dominates-in-another-world-with-garbage-balancing-season-2-f383t6?ep=11&lang=dub&nid=6ab3f4b0c9f0d9d0c1e2&type=anime',
                        image: 'https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx209983-sFOcKyqMufxb.jpg',
                        created_at: new Date(Date.now() - 3600_000 * 1440).toISOString(),
                        read: false
                }
	];

	const posts: Post[] = seedPosts.map((p) => ({
		...p,
		content: p.content ?? '',
		id: uid(),
		user_id:
			users.find((u) => u.username.toLowerCase() === p.author.toLowerCase())?.id ?? demo.id,
		category_id:
			({ General: 1, News: 2, Recommendations: 3, 'Art & Media': 4, Discussion: 5, 'Help & Support': 6, Feedback: 7 } as Record<string, number>)[
				p.category
			] ?? 1,
		locked: false,
		spoiler: false,
		slug: `${p.title.toLowerCase().replace(/[^\w\s-]/g, '').trim().replace(/\s+/g, '-').slice(0, 48)}-${uid(3)}`,
		media: p.cover ? [{ type: 'image' as const, url: p.cover }] : [],
		anime: null
	}));

	const rooms: Room[] = [
			{
				id: 'room-01',
				slug: 'one-piece',
				name: "ONE PIECE",
				host_id: demo.id,
				host_name: "Aad005",
				anime_id: 'one-piece-133vx0',
				episode_id: '1140',
				is_public: true,
				password: null,
				participants: 4,
				status: 'live',
				duration: 12,
				created_at: new Date(Date.now() - 1000 * 60 * 37).toISOString()
			},
			{
				id: 'room-02',
				slug: 'high-school-dxd',
				name: "High School DxD",
				host_id: demo.id,
				host_name: "lalala",
				anime_id: 'tokyo-ghoul-uzllwc',
				episode_id: '3',
				is_public: true,
				password: null,
				participants: 1,
				status: 'live',
				duration: 19,
				created_at: new Date(Date.now() - 1000 * 60 * 74).toISOString()
			},
			{
				id: 'room-03',
				slug: 'tokyo-ghoul-re',
				name: "Tokyo Ghoul:re",
				host_id: demo.id,
				host_name: "Alazka",
				anime_id: 'tokyo-ghoul-uzllwc',
				episode_id: '1',
				is_public: true,
				password: null,
				participants: 3,
				status: 'ended',
				duration: 26,
				created_at: new Date(Date.now() - 1000 * 60 * 111).toISOString()
			},
			{
				id: 'room-04',
				slug: 'jujutsu-kaisen-star-dust-revolt',
				name: "Jujutsu Kaisen: Star Dust Revolt PT. 10",
				host_id: demo.id,
				host_name: "Skytheher",
				anime_id: 'jujutsu-kaisen-1iybib',
				episode_id: '10',
				is_public: true,
				password: null,
				participants: 2,
				status: 'live',
				duration: 15,
				created_at: new Date(Date.now() - 1000 * 60 * 148).toISOString()
			},
			{
				id: 'room-05',
				slug: 'aizen-finchub',
				name: "aizen finchub",
				host_id: demo.id,
				host_name: "Talamin",
				anime_id: 'jujutsu-kaisen-1iybib',
				episode_id: '2',
				is_public: true,
				password: null,
				participants: 1,
				status: 'waiting',
				duration: 22,
				created_at: new Date(Date.now() - 1000 * 60 * 185).toISOString()
			},
			{
				id: 'room-06',
				slug: 'devilman-crybaby',
				name: "Devilman Crybaby",
				host_id: demo.id,
				host_name: "mad",
				anime_id: 'naruto-13dvip',
				episode_id: '1',
				is_public: true,
				password: null,
				participants: 1,
				status: 'ended',
				duration: 29,
				created_at: new Date(Date.now() - 1000 * 60 * 222).toISOString()
			},
			{
				id: 'room-07',
				slug: 're-zero-starting-life',
				name: "Re:ZERO -Starting Life in Another World-",
				host_id: demo.id,
				host_name: "trapstarPp",
				anime_id: 'sousou-no-frieren-14abgh',
				episode_id: '1',
				is_public: true,
				password: null,
				participants: 5,
				status: 'waiting',
				duration: 18,
				created_at: new Date(Date.now() - 1000 * 60 * 259).toISOString()
			},
			{
				id: 'room-08',
				slug: 'naruto',
				name: "Naruto",
				host_id: demo.id,
				host_name: "dontevedad",
				anime_id: 'naruto-13dvip',
				episode_id: '135',
				is_public: true,
				password: null,
				participants: 2,
				status: 'waiting',
				duration: 25,
				created_at: new Date(Date.now() - 1000 * 60 * 296).toISOString()
			},
			{
				id: 'room-09',
				slug: 'k-on',
				name: "K-ON!",
				host_id: demo.id,
				host_name: "LADY",
				anime_id: 'kusuriya-no-hitorigoto-3rd-season-q4hwde',
				episode_id: '4',
				is_public: true,
				password: null,
				participants: 2,
				status: 'live',
				duration: 14,
				created_at: new Date(Date.now() - 1000 * 60 * 333).toISOString()
			},
			{
				id: 'room-10',
				slug: 'apothecary-diaries-s3',
				name: "The Apothecary Diaries Season 3",
				host_id: demo.id,
				host_name: "7amada",
				anime_id: 'kusuriya-no-hitorigoto-3rd-season-q4hwde',
				episode_id: '3',
				is_public: true,
				password: null,
				participants: 1,
				status: 'waiting',
				duration: 21,
				created_at: new Date(Date.now() - 1000 * 60 * 370).toISOString()
			},
			{
				id: 'room-11',
				slug: 'ni-hi-america',
				name: "Ni-hi America Ver. 1.5",
				host_id: demo.id,
				host_name: "LADY",
				anime_id: 'one-piece-133vx0',
				episode_id: '1',
				is_public: true,
				password: null,
				participants: 1,
				status: 'waiting',
				duration: 28,
				created_at: new Date(Date.now() - 1000 * 60 * 407).toISOString()
			},
			{
				id: 'room-12',
				slug: 'frieren-beyond-journeys-end',
				name: "Frieren: Beyond Journey\u2019s End",
				host_id: demo.id,
				host_name: "cidx",
				anime_id: 'sousou-no-frieren-14abgh',
				episode_id: '10',
				is_public: true,
				password: null,
				participants: 1,
				status: 'ended',
				duration: 17,
				created_at: new Date(Date.now() - 1000 * 60 * 444).toISOString()
			},
			{
				id: 'room-13',
				slug: 'solo-leveling',
				name: "Solo Leveling",
				host_id: demo.id,
				host_name: "Aad005",
				anime_id: 'jujutsu-kaisen-1iybib',
				episode_id: '12',
				is_public: true,
				password: null,
				participants: 6,
				status: 'live',
				duration: 24,
				created_at: new Date(Date.now() - 1000 * 60 * 481).toISOString()
			},
			{
				id: 'room-14',
				slug: 'chainsaw-man',
				name: "Chainsaw Man",
				host_id: demo.id,
				host_name: "mad",
				anime_id: 'naruto-13dvip',
				episode_id: '7',
				is_public: true,
				password: null,
				participants: 3,
				status: 'waiting',
				duration: 13,
				created_at: new Date(Date.now() - 1000 * 60 * 518).toISOString()
			},
			{
				id: 'room-15',
				slug: 'bocchi-the-rock',
				name: "Bocchi the Rock!",
				host_id: demo.id,
				host_name: "lalala",
				anime_id: 'kusuriya-no-hitorigoto-3rd-season-q4hwde',
				episode_id: '5',
				is_public: true,
				password: null,
				participants: 2,
				status: 'live',
				duration: 20,
				created_at: new Date(Date.now() - 1000 * 60 * 555).toISOString()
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
		chat: [],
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
		requests: [
			{
				id: 'rq-01',
				user_id: 'sys',
				title: "Solo Leveling -ReAwakening-",
				anilist_id: 900000,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 37).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 3).toISOString(),
				votes: 4892,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx16498-buvcRTBx4NSm.jpg",
				format: "Movie",
				year: 2024,
				requested_by: 'reanime'
			},
			{
				id: 'rq-02',
				user_id: 'sys',
				title: "Rascal Does Not Dream of a Dear Friend",
				anilist_id: 900001,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 130).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 14).toISOString(),
				votes: 3795,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx101922-WBsBl0ClmgYL.jpg",
				format: "Movie",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-03',
				user_id: 'sys',
				title: "JUJUTSU KAISEN: Execution - Shibuya Incident x The Culling Game Begins-",
				anilist_id: 900002,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 223).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 25).toISOString(),
				votes: 3214,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx113415-LHBAeoZDIsnF.jpg",
				format: "TV",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-04',
				user_id: 'sys',
				title: "Sh\u014db\u014d Genz\u014d: The Cutting Dance Reigen",
				anilist_id: 900003,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 316).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 36).toISOString(),
				votes: 2911,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx1535-kUgkcrfOrkUM.jpg",
				format: "Movie",
				year: 2025,
				requested_by: 'reanime'
			},
			{
				id: 'rq-05',
				user_id: 'sys',
				title: "The Irregular at Magic High School: The Movie \u2013 Yotsuba Succession Arc",
				anilist_id: 900004,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 409).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 47).toISOString(),
				votes: 1977,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21459-nYh85uj2Fuwr.jpg",
				format: "Movie",
				year: 2024,
				requested_by: 'reanime'
			},
			{
				id: 'rq-06',
				user_id: 'sys',
				title: "Puella Magi Madoka Magica the Movie: Walpurgisnacht Rising",
				anilist_id: 900005,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 502).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 58).toISOString(),
				votes: 1656,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx11061-y5gsT1hoHuHw.png",
				format: "Movie",
				year: 2025,
				requested_by: 'reanime'
			},
			{
				id: 'rq-07',
				user_id: 'sys',
				title: "Made in Abyss: Mezameru Shinpi",
				anilist_id: 900006,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 595).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 69).toISOString(),
				votes: 850,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21087-B5DHjqZ3kW4b.jpg",
				format: "Movie",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-08',
				user_id: 'sys',
				title: "Kimi to Hanabi to Yakusoku wo",
				anilist_id: 900007,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 688).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 80).toISOString(),
				votes: 630,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21-ELSYx3yMPcKM.jpg",
				format: "TV",
				year: 2025,
				requested_by: 'reanime'
			},
			{
				id: 'rq-09',
				user_id: 'sys',
				title: "Tonsei Shikkan: Shina Datto Kaminari: Sukueru no Rantisu",
				anilist_id: 900008,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 781).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 91).toISOString(),
				votes: 575,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/b20605-k665mVkSug8D.jpg",
				format: "TV",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-10',
				user_id: 'sys',
				title: "Shin-Chan",
				anilist_id: 900009,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 874).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 102).toISOString(),
				votes: 575,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx20958-HuFJyr54Mmir.jpg",
				format: "TV",
				year: 1992,
				requested_by: 'reanime'
			},
			{
				id: 'rq-11',
				user_id: 'sys',
				title: "JoJo no Kimyou na Bouken: Phantom Blood",
				anilist_id: 900010,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 967).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 113).toISOString(),
				votes: 742,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx5114-nSWCgQlmOMtj.jpg",
				format: "TV",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-12',
				user_id: 'sys',
				title: "Seitokai ni mo Ana wa Aru! PV",
				anilist_id: 900011,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1060).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 124).toISOString(),
				votes: 638,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx20-dE6UHbFFg1A5.jpg",
				format: "ONA",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-13',
				user_id: 'sys',
				title: "Pico to Chico",
				anilist_id: 900012,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1153).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 135).toISOString(),
				votes: 575,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx20954-sYRfE5jQRtSB.jpg",
				format: "OVA",
				year: 2025,
				requested_by: 'reanime'
			},
			{
				id: 'rq-14',
				user_id: 'sys',
				title: "Pico x Coco x Chico",
				anilist_id: 900013,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1246).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 146).toISOString(),
				votes: 573,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx11757-SxYDUzdr9rh2.jpg",
				format: "OVA",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-15',
				user_id: 'sys',
				title: "To You in the Beyond",
				anilist_id: 900014,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1339).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 157).toISOString(),
				votes: 522,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21519-SUo3ZQuCbYhJ.png",
				format: "Movie",
				year: 2025,
				requested_by: 'reanime'
			},
			{
				id: 'rq-16',
				user_id: 'sys',
				title: "Doraemon",
				anilist_id: 900015,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1432).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 168).toISOString(),
				votes: 427,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx99147-AiPDD8cwlCfi.jpg",
				format: "TV",
				year: 1979,
				requested_by: 'reanime'
			},
			{
				id: 'rq-17',
				user_id: 'sys',
				title: "Boku no Chissana Natsu Monogatari",
				anilist_id: 900016,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1525).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 179).toISOString(),
				votes: 423,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21856-gutauxhWAwn6.png",
				format: "Movie",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-18',
				user_id: 'sys',
				title: "Kimi ni Todoke 2nd Season Specials",
				anilist_id: 900017,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1618).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 190).toISOString(),
				votes: 421,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx110277-sKUNXAsWMNFw.jpg",
				format: "Special",
				year: 2011,
				requested_by: 'reanime'
			},
			{
				id: 'rq-19',
				user_id: 'sys',
				title: "Sword Art Online: Fatal Bullet - The Third Episode-",
				anilist_id: 900018,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1711).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 201).toISOString(),
				votes: 403,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx127230-DdP4vAdssLoz.png",
				format: "Special",
				year: 2018,
				requested_by: 'reanime'
			},
			{
				id: 'rq-20',
				user_id: 'sys',
				title: "Seven Mortal Sins: This Is Indeed the Work of Demons...",
				anilist_id: 900019,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1804).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 212).toISOString(),
				votes: 383,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx101759-8UR7r9MNVpz2.jpg",
				format: "TV",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-21',
				user_id: 'sys',
				title: "Meitantei Conan: Highway no Datenshi",
				anilist_id: 900020,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1897).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 223).toISOString(),
				votes: 357,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21355-wRVUrGxpvIQQ.jpg",
				format: "Movie",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-22',
				user_id: 'sys',
				title: "Maomao no Hitorigoto 3rd Season",
				anilist_id: 900021,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 1990).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 234).toISOString(),
				votes: 351,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx21507-6YUSbh2m0N1p.jpg",
				format: "TV",
				year: 2027,
				requested_by: 'reanime'
			},
			{
				id: 'rq-23',
				user_id: 'sys',
				title: "Hirano to Kaguya",
				anilist_id: 900022,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 2083).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 245).toISOString(),
				votes: 350,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx20755-dWrhs569YGUO.jpg",
				format: "TV",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-24',
				user_id: 'sys',
				title: "Jujutsu Kaisen Modulo PV",
				anilist_id: 900023,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 2176).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 256).toISOString(),
				votes: 341,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx20665-TLgkL8T8IRFd.png",
				format: "ONA",
				year: 2026,
				requested_by: 'reanime'
			},
			{
				id: 'rq-25',
				user_id: 'sys',
				title: "Tian Guan Ci Fu's Short Film",
				anilist_id: 900024,
				status: 'pending',
				created_at: new Date(Date.now() - 1000 * 60 * 2269).toISOString(),
				last_at: new Date(Date.now() - 1000 * 60 * 267).toISOString(),
				votes: 320,
				cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx104578-k61nx3LPjvgd.jpg",
				format: "Special",
				year: 2026,
				requested_by: 'reanime'
			}
		],
		shop_claims: [],
		level_events: []
	};
}

let cache: DB | null = null;
let cacheStamp = 0;
let pgVersion = 0;
let pending: Promise<void> | null = null;
let dirty = false;
let initialised = false;
let lastRefresh = 0;

// Sync scripts rewrite the db file out of process; reload when the file is newer.
export function db(): DB {
	if (cache && pgEnabled()) {
		if (!cache.chat) cache.chat = [];
		return cache;
	}
	mkdirSync(DATA_DIR, { recursive: true });
	const stamp = existsSync(DB_FILE) ? statSync(DB_FILE).mtimeMs : 0;
	if (cache && stamp <= cacheStamp) return cache;
	if (existsSync(DB_FILE)) {
		cache = JSON.parse(readFileSync(DB_FILE, 'utf8')) as DB;
	} else {
		cache = seed();
		writeFileSync(DB_FILE, JSON.stringify(cache, null, 1));
	}
	cacheStamp = existsSync(DB_FILE) ? statSync(DB_FILE).mtimeMs : Date.now();
	return cache;
}

/**
 * Load the document from Postgres once per process, seeding the row from
 * db.json (or the built-in seed) the first time. No-op without DATABASE_URL.
 */
export async function initStore(): Promise<void> {
	if (initialised) return;
	initialised = true;
	if (!pgEnabled()) return;
	await ensureSchema();
	const row = await loadDoc<DB>();
	if (row) {
		cache = row.doc;
		pgVersion = row.version;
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
	}
}

/**
 * Serverless instances each hold a copy of the document, so a request must not
 * act on a stale one. Refreshing per request keeps reads current; the write
 * path merges when another instance committed first, so appends (signups, chat,
 * comments) are never dropped by a lost update.
 */
export async function refreshStore(): Promise<void> {
	if (!pgEnabled() || !cache || dirty || pending) return;
	const now = Date.now();
	if (now - lastRefresh < 200) return;
	lastRefresh = now;
	try {
		const row = await loadDoc<DB>();
		if (row && row.version > pgVersion) {
			cache = row.doc;
			if (!cache.chat) cache.chat = [];
			pgVersion = row.version;
		}
	} catch (err) {
		console.error('[db] refresh failed:', (err as Error).message);
	}
}

const COLLECTIONS = [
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
	'shop_claims'
] as const;

/** Additive merge: remote wins for known ids, our new rows are appended. */
function mergeDocs(remote: DB, local: DB): DB {
	const merged = { ...remote } as DB;
	for (const key of COLLECTIONS) {
		const localRows = (local as unknown as Record<string, { id?: string }[]>)[key];
		if (!Array.isArray(localRows)) continue;
		const remoteRows = ((remote as unknown as Record<string, { id?: string }[]>)[key] ?? []).slice();
		const seen = new Set(remoteRows.map((r) => r.id));
		for (const row of localRows) if (row.id && !seen.has(row.id)) remoteRows.push(row);
		(merged as unknown as Record<string, unknown>)[key] = remoteRows;
	}
	return merged;
}

export function save(): void {
	if (!cache) return;
	if (!pgEnabled()) {
		mkdirSync(dirname(DB_FILE), { recursive: true });
		writeFileSync(DB_FILE, JSON.stringify(cache, null, 1));
		cacheStamp = statSync(DB_FILE).mtimeMs;
		return;
	}
	dirty = true;
	schedule();
}

function schedule(): void {
	if (pending) return;
	pending = (async () => {
		let failed = false;
		try {
			while (dirty) {
				dirty = false;
				const snapshot = cache!;
				let next = await writeDoc(snapshot, pgVersion);
				if (next === null) {
					// Another instance committed first: re-read, merge our new rows in,
					// then retry so nothing we just created is lost.
					const remote = await loadDoc<DB>();
					if (remote) {
						cache = mergeDocs(remote.doc, snapshot);
						pgVersion = remote.version;
						next = await writeDoc(cache, pgVersion);
					}
					if (next === null) {
						console.warn('[db] write conflict: another writer is active');
						dirty = true;
						break;
					}
				}
				pgVersion = next;
			}
		} catch (err) {
			failed = true;
			dirty = true;
			console.error('[db] persist failed:', (err as Error).message);
		} finally {
			pending = null;
		}
		if (dirty && failed) {
			await new Promise((r) => setTimeout(r, 250));
			schedule();
		} else if (dirty) {
			schedule();
		}
	})();
}

/** Await any scheduled write. Called before a response leaves the server. */
export async function flush(): Promise<void> {
	if (pending) await pending;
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
	ago: timeAgoLong(u.created_at),
	xp: u.xp,
	level: u.level,
	selenite: u.selenite,
	badges: u.badges
});
