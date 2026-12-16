import { readFileSync, writeFileSync, mkdirSync, existsSync, statSync } from 'node:fs';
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
	process.env.REANIME_DATA_DIR ?? join(process.env.VERCEL ? '/tmp' : process.cwd(), process.env.VERCEL ? 'reanime' : 'data/runtime');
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

	const users = [demo, ...staff, ...community];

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
			title: "Reanime Art Event!",
			content:
				"Post your fan art in #art-media this month. The three most upvoted pieces get a profile frame and 1,000 Selenite.",
			category: "News",
			category_id: 2,
			flair: "Announcement",
			user_id: "6a6a1fea81665bfc1d8e",
			votes: 312,
			comments: 41,
			views: 2307,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 6).toISOString(),
			pinned: true,
			locked: false,
			spoiler: false,
			slug: "reanime-art-event-91c4a0"
		},
		{
			id: uid(),
			title: "USA users only: reading issues",
			content:
				"A few of you reported chapters not loading and the chatroom dropping connections. Reply with your browser and region so we can pin it down.",
			category: "News",
			category_id: 2,
			flair: "Announcement",
			user_id: "6a6a1fea81665bfc1d91",
			votes: 188,
			comments: 27,
			views: 1397,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 11).toISOString(),
			pinned: true,
			locked: false,
			spoiler: false,
			slug: "reading-issues-contest-chatroom-2f81b7"
		},
		{
			id: uid(),
			title: "Giveaway 650+ Selenite",
			content:
				"This giveaway is mainly to test out the new tool and to encourage others to use it. Drop a comment with your favourite seasonal and a winner is picked at random on Friday.",
			category: "General",
			category_id: 1,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1d8e",
			votes: 22,
			comments: 18,
			views: 208,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 26).toISOString(),
			pinned: true,
			locked: false,
			spoiler: false,
			slug: "giveaway-650-selenite-c15b6e"
		},
		{
			id: uid(),
			title: "Sword Snobbery",
			content:
				"Hot take: a blade with a back story beats a beam weapon every time. The shows that made swords feel heavy \u2014 and the ones where it felt like a prop.",
			category: "Discussion",
			category_id: 5,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1da1",
			votes: 3,
			comments: 3,
			views: 30,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 4).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "sword-snobbery-77aa10"
		},
		{
			id: uid(),
			title: "Pooch from ost is a bum fr",
			content:
				"Tell me why this man wanted to fight for his country and then disappeared for half the arc. A whole episode of monologue and no sword swings.",
			category: "General",
			category_id: 1,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1da7",
			votes: 3,
			comments: 1,
			views: 24,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 8).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "pooch-from-ost-is-a-bum-fr-1cb993"
		},
		{
			id: uid(),
			title: "Pokellion Day 9",
			content:
				"Daily challenge: name the season that gave us the worst popularity answers. Answer in the replies, no looking it up.",
			category: "General",
			category_id: 1,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1da8",
			votes: 4,
			comments: 4,
			views: 40,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 12).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "pokellion-day-9-4d2e6f",
			media: [{ type: "image", url: "https://image.tmdb.org/t/p/w780/94GLmulA9qVGsuo9kLpVKi01E2Z.jpg", alt: "Pokellion day 9"}]
		},
		{
			id: uid(),
			title: "\"Loved ones will always watch over you.\" \u2014 Violet Evergarden (Ep. 10)",
			content:
				"I saw the twist coming from a mile away and it still broke me. Easily one of the best single episodes of anything I have watched.",
			category: "Discussion",
			category_id: 5,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1da5",
			votes: 4,
			comments: 2,
			views: 34,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 16).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "loved-ones-will-always-watch-over-you-aa31c5",
			media: [{ type: "image", url: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21827-ubzq619ZA2E9.png", alt: "Violet Evergarden"}],
			anime: { id: 21827, slug: 'violet-evergarden-2ugozr', title: "Violet Evergarden", cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21827-ubzq619ZA2E9.png", year: 2018, genres: ["Drama", "Fantasy", "Slice of Life"] }
		},
		{
			id: uid(),
			title: "IDK",
			content:
				"So unfortunate that the site removed the chat. You can talk in the episode comments and the player opens its own sidebar now, people just have to scroll.",
			category: "Feedback",
			category_id: 7,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1da3",
			votes: 4,
			comments: 2,
			views: 34,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 20).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "idk-6b0d21"
		},
		{
			id: uid(),
			title: "go for it Nakanura \ud83d\udd25\ud83d\udd25",
			content:
				"With the manga wrapping up, is there another season coming? I am mildly curious but the last episodes felt like a cliffhanger for a film.",
			category: "Discussion",
			category_id: 5,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1da2",
			votes: 3,
			comments: 2,
			views: 27,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 24).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "go-for-it-nakanura-8f15aa"
		},
		{
			id: uid(),
			title: "Your opinion on the anime 'Overgeared':",
			content:
				"I binged the whole thing in two nights and I still cannot tell whether I liked it. The crafting scenes carry it for me.",
			category: "Recommendations",
			category_id: 3,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1da6",
			votes: 5,
			comments: 5,
			views: 50,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 28).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "your-opinion-on-overgeared-3c9df2"
		},
		{
			id: uid(),
			title: "Hello",
			content:
				"May I take your time? I would love some recommendations for action and school anime. I tried the seasonal page but the list is huge.",
			category: "Recommendations",
			category_id: 3,
			flair: "Question",
			user_id: "6a6a1fea81665bfc1da4",
			votes: 1,
			comments: 1,
			views: 10,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 33).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "hello-5d70be"
		},
		{
			id: uid(),
			title: "Jujutsu Kaisen: goto didn't leave gojo and yuji didn't eat the finger",
			content:
				"No spoilers past the anime please. Just me laughing at how fast this week escalated compared to the last arc.",
			category: "Discussion",
			category_id: 5,
			flair: "Spoiler",
			user_id: "6a6a1fea81665bfc1da7",
			votes: 7,
			comments: 8,
			views: 73,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 38).toISOString(),
			pinned: false,
			locked: false,
			spoiler: true,
			slug: "jujutsu-kaisen-goto-didnt-leave-gojo-9f2c14",
			media: [{ type: "image", url: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx113415-LHBAeoZDIsnF.jpg", alt: "Jujutsu Kaisen"}],
			anime: { id: 113415, slug: 'jujutsu-kaisen-1iybib', title: "JUJUTSU KAISEN", cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx113415-LHBAeoZDIsnF.jpg", year: 2020, genres: ["Action", "Supernatural"] }
		},
		{
			id: uid(),
			title: "DEC 16: CRAZY ANIME FACTS & MYSTERIES. DAY: 9 / 365",
			content:
				"Today: the hunter licence exam numbers are real world exam trivia. Swipe for the panel that started the theory.",
			category: "Art & Media",
			category_id: 4,
			flair: "Discussion",
			user_id: "6a6a1fea81665bfc1da5",
			votes: 8,
			comments: 4,
			views: 68,
			created_at: new Date(Date.now() - 1000 * 60 * 60 * 44).toISOString(),
			pinned: false,
			locked: false,
			spoiler: false,
			slug: "dec-16-crazy-anime-facts-day-9-2ab6e8",
			media: [{ type: "image", url: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx11061-y5gsT1hoHuHw.png", alt: "Hunter x Hunter"}],
			anime: { id: 11061, slug: 'hunterhunter-2011-13nzfd', title: "Hunter x Hunter (2011)", cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/medium/bx11061-y5gsT1hoHuHw.png", year: 2011, genres: ["Action", "Adventure", "Fantasy"] }
		},
                {
                        id: uid(),
                        title: "The scene you always rewatch",
                        content:
                                "Not the whole episode, just the scene. Mine is the elevator ride in Violet Evergarden Ep. 10; the silence does more work than any monologue could.\n\nI keep a short list of scenes I put on when I have five minutes and no patience for anything new: the rooftop in A Silent Voice, the last two minutes of Your Name, and the training montage in Hajime no Ippo where he counts the leaves.\n\nCurious what everyone else has, and whether it is about the animation or the memory attached to it.",
                        category: "Discussion",
                        category_id: 5,
                        flair: "Discussion",
                        user_id: "6a6a1fea81665bfc1d9a",
                        votes: 64,
                        comments: 38,
                        views: 812,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 44).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "the-one-scene-you-rewatch-3f81aa",
                        media: [{ type: "image", url: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/21827-4j8Fz0kvVJpD.jpg", alt: "Violet Evergarden" }]
                },
                {
                        id: uid(),
                        title: "Subtitles: which renderer do you actually use?",
                        content:
                                "I have been switching between the default and the bordered style depending on the show. Bordered wins for anything with a bright sky, default wins everywhere else.\n\nFont size at 100% on desktop is fine but on a tablet I end up at 120% and it covers half the frame in letterboxed shows.\n\nIf you have a setup that survives both a dark scene and a white-out flash, post it.",
                        category: "Help & Support",
                        category_id: 6,
                        flair: "Question",
                        user_id: "6a6a1fea81665bfc1d92",
                        votes: 27,
                        comments: 19,
                        views: 431,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 52).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "subtitles-which-renderer-9c02be"
                },
                {
                        id: uid(),
                        title: "Fall 2026 mid-season check-in: what survived the three episode rule?",
                        content:
                                "Dropped two, kept six, and one I only kept because the opening is too good to skip.\n\nThe surprise for me is the quiet slice of life I started as background noise; it is now the thing I watch first on the day it airs. The one with the long title about a second lease on life has better pacing than anything else this season, and it is not close.\n\nWhat are you still watching, and what did you drop?",
                        category: "Recommendations",
                        category_id: 3,
                        flair: "Discussion",
                        user_id: "6a6a1fea81665bfc1d94",
                        votes: 41,
                        comments: 26,
                        views: 588,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 60).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "fall-2026-mid-season-check-in-2d1e44",
                        media: [{ type: "image", url: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/21-wf37VakJmZqs.jpg", alt: "One Piece" }],
                        anime: { id: 21, slug: 'one-piece-xamk74', title: "ONE PIECE", cover: "https://s4.anilist.co/file/anilistcdn/media/anime/cover/large/bx21-ELSYx3yMPcKM.jpg", year: 1999, genres: ["Action", "Adventure", "Comedy"] }
                },
                {
                        id: uid(),
                        title: "The weekly watch party was the best two hours of my week",
                        content:
                                "Twelve people in a room, one person pausing every time someone typed 'wait what', and a chat that moved faster than the subs could be read.\n\nThe sync held for the whole episode. One person joined twenty minutes late and the room dropped them straight to the current timestamp, which is a nicer touch than I expected.\n\nSame time next week, same show, bring snacks.",
                        category: "General",
                        category_id: 1,
                        flair: "Discussion",
                        user_id: "6a6a1fea81665bfc1d8f",
                        votes: 33,
                        comments: 14,
                        views: 402,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 70).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "weekly-watch-party-best-two-hours-77b1c3"
                },
                {
                        id: uid(),
                        title: "Level 40 and the profile finally looks like something",
                        content:
                                "Took about six weeks of daily claims and the quests on the side. The frame at 40 is the first one that does not look like a sticker.\n\nThe XP curve is steep after 30 though; the daily claim is worth more than an hour of watching, which is either generous or a hint.\n\nAnyone past 60? Curious where the next cosmetic unlock lands.",
                        category: "General",
                        category_id: 1,
                        flair: "Discussion",
                        user_id: "6a6a1fea81665bfc1d95",
                        votes: 19,
                        comments: 11,
                        views: 267,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 80).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "level-40-profile-looks-like-something-51fa09"
                },
                {
                        id: uid(),
                        title: "Bug: schedule shows yesterday as today when your timezone is ahead of UTC",
                        content:
                                "Reproduced on two devices. The day tabs are correct but the row for a late-night broadcast lands on the wrong day if your system timezone is ahead of the server.\n\nSteps: set the clock to JST, open the schedule, look at the Monday column at 01:00 JST. The episode appears under Sunday.\n\nEverything else is fine; the countdown in the corner is right, which makes me think the row grouping uses the raw timestamp.",
                        category: "Help & Support",
                        category_id: 6,
                        flair: "Bug",
                        user_id: "6a6a1fea81665bfc1d96",
                        votes: 12,
                        comments: 9,
                        views: 198,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 92).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "schedule-timezone-bug-1c7d20"
                },
                {
                        id: uid(),
                        title: "Best arc that a single season could not contain",
                        content:
                                "Some arcs are too long for twelve episodes and you can feel the compression in the second half. Others get exactly the room they need.\n\nThe ones that suffer worst are the ones with a big cast: every character gets an introduction and nobody gets a conclusion. The ones that work are usually two-hander arcs where the camera never leaves the pair.\n\nName one that needed twice the runtime and one that was perfectly paced.",
                        category: "Discussion",
                        category_id: 5,
                        flair: "Discussion",
                        user_id: "6a6a1fea81665bfc1d97",
                        votes: 29,
                        comments: 22,
                        views: 511,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 104).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "best-arc-single-season-could-not-contain-0ba9f2"
                },
                {
                        id: uid(),
                        title: "The shop rotation changed and my saved Selenite is gone in a week",
                        content:
                                "Christmas 2026 dropped and every frame in it is better than the ones I already own. I had 2,400 saved for a rainy day; that rainy day is now.\n\nThe nameplates are the surprise. I assumed they would be a flat text colour and they are actually animated, which is either good value or a warning sign.\n\nWhat did everyone pick up?",
                        category: "General",
                        category_id: 1,
                        flair: "Discussion",
                        user_id: "6a6a1fea81665bfc1d98",
                        votes: 24,
                        comments: 17,
                        views: 356,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 116).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "shop-rotation-changed-selenite-gone-4e6c8d"
                },
                {
                        id: uid(),
                        title: "Watchers of the long-runners: how do you keep track?",
                        content:
                                "Three hundred episodes behind on one show and forty on another, and my watchlist has no idea what to do with either.\n\nThe progress bar is honest about where I am but not about how long it will take; one episode of a weekly is twenty minutes and one episode of a long-runner is a decision about the next month.\n\nI have started keeping a paper list. It is not faster. It is at least calmer.",
                        category: "Help & Support",
                        category_id: 6,
                        flair: "Question",
                        user_id: "6a6a1fea81665bfc1d9b",
                        votes: 16,
                        comments: 12,
                        views: 221,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 128).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "watchers-of-long-runners-how-do-you-track-62a1c4",
                        media: [{ type: "image", url: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/11061-x4pZU0n6Urr1.jpg", alt: "Hunter x Hunter" }]
                },
                {
                        id: uid(),
                        title: "On the shape of an opening",
                        content:
                                "The good ones cut on the chorus and the great ones plant a character beat in the first four frames that you only notice on the fifth rewatch.\n\nThe ones that fail usually fail in the same way: too many characters, no motion, and a title card that lands a beat too late. You can tell within ten seconds whether the production had a plan.\n\nPost the opening you think is the best edited, not the catchiest song.",
                        category: "Art & Media",
                        category_id: 4,
                        flair: "Discussion",
                        user_id: "6a6a1fea81665bfc1d9c",
                        votes: 52,
                        comments: 31,
                        views: 704,
                        created_at: new Date(Date.now() - 1000 * 60 * 60 * 140).toISOString(),
                        pinned: false,
                        locked: false,
                        spoiler: false,
                        slug: "on-the-shape-of-an-opening-9d3f07",
                        media: [{ type: "image", url: "https://s4.anilist.co/file/anilistcdn/media/anime/banner/16498-8jpAKnnG8dEI.jpg", alt: "Attack on Titan" }]
                },
	];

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

// Sync scripts rewrite the db file out of process; reload when the file is newer.
export function db(): DB {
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

export function save(): void {
	if (!cache) return;
	mkdirSync(dirname(DB_FILE), { recursive: true });
	writeFileSync(DB_FILE, JSON.stringify(cache, null, 1));
	cacheStamp = statSync(DB_FILE).mtimeMs;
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
