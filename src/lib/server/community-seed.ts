import { randomBytes } from 'node:crypto';
import type { Post, User } from './db';

/**
 * A quiet install would otherwise show an empty hub, so the community starts
 * with a handful of fixture accounts and a page worth of posts. Authors are
 * invented; nothing here mirrors a real person.
 */
const AUTHORS: {
	username: string;
	display: string;
	role: User['role'];
	level: number;
	selenite: number;
	pfp: string;
	badges: string[];
	rn: [string, string, string];
}[] = [
	{
		username: 'kuro_neko',
		display: 'KuroNeko',
		role: 'Mod',
		level: 68,
		selenite: 18400,
		pfp: '/authors/author-833e29c3.png',
		badges: ['mod', 'veteran'],
		rn: ['rn-neon', '#63d886', '0s']
	},
	{
		username: 'hoshino',
		display: 'Hoshino',
		role: 'Admin',
		level: 92,
		selenite: 41250,
		pfp: '/authors/author-e9df58fc.png',
		badges: ['staff', 'founder'],
		rn: ['rn-aurora', '#a78bfa', '0.4s']
	},
	{
		username: 'sakura_dev',
		display: 'sakura.dev',
		role: 'User',
		level: 27,
		selenite: 3120,
		pfp: '',
		badges: ['regular'],
		rn: ['', '#7dd3fc', '0s']
	},
	{
		username: 'mika',
		display: 'Mika',
		role: 'User',
		level: 19,
		selenite: 1580,
		pfp: '',
		badges: ['regular'],
		rn: ['', '#f0abfc', '0s']
	},
	{
		username: 'rin_',
		display: 'Rin',
		role: 'User',
		level: 33,
		selenite: 5240,
		pfp: '',
		badges: ['helper'],
		rn: ['', '#fcd34d', '0s']
	},
	{
		username: 'tetsuya',
		display: 'Tetsuya',
		role: 'User',
		level: 55,
		selenite: 11890,
		pfp: '',
		badges: ['platinum'],
		rn: ['rn-platinum', '#e5e7eb', '0.2s']
	},
	{
		username: 'nova',
		display: 'Nova',
		role: 'User',
		level: 61,
		selenite: 14260,
		pfp: '',
		badges: ['platinum', 'artist'],
		rn: ['rn-platinum', '#fca5a5', '0.6s']
	},
	{
		username: 'yuki',
		display: 'Yuki',
		role: 'User',
		level: 12,
		selenite: 640,
		pfp: '',
		badges: ['newcomer'],
		rn: ['', '#a3e635', '0s']
	},
	{
		username: 'kaz',
		display: 'Kaz',
		role: 'User',
		level: 8,
		selenite: 310,
		pfp: '',
		badges: ['newcomer'],
		rn: ['', '#93c5fd', '0s']
	},
	{
		username: 'aoi',
		display: 'Aoi',
		role: 'User',
		level: 24,
		selenite: 2260,
		pfp: '',
		badges: ['regular'],
		rn: ['', '#fdba74', '0s']
	}
];

export function seedCommunityAuthors(hash: (password: string) => string): User[] {
	const now = Date.now();
	return AUTHORS.map((a, i) => ({
		id: `author-${i + 1}`,
		username: a.username,
		email: `${a.username}@fixture.reanime.local`,
		password: hash(randomBytes(24).toString('hex')),
		role: a.role,
		created_at: new Date(now - (400 - i * 21) * 86_400_000).toISOString(),
		xp: a.level * a.level * 90,
		level: a.level,
		selenite: a.selenite,
		pfp: a.pfp,
		banner: '',
		bio: '',
		display_name: a.display,
		avatarFrame: i % 3 === 0 ? 'frame-neon' : '',
		nameplate: i % 4 === 0 ? 'plate-aurora' : '',
		profileEffect: '',
		title: '',
		isPrivate: false,
		showOnlineStatus: false,
		settings: {
			defaultLang: true,
			preferDub: false,
			skipIntro: true,
			skipOutro: false,
			autoNext: true,
			autoPlay: true,
			showComments: true,
			dimWatched: true,
			publicWatchlist: true,
			syncPercentage: 90,
			notifLang: 'all',
			notifFolders: ['anime', 'community'],
			hideWatching: false,
			watchingVisibility: 'public',
			watchlistVisibility: 'public',
			notifFriends: true,
			notifNews: true,
			friendActivity: true
		},
		badges: a.badges,
		streak: 3 + (i % 9),
		last_claim: null,
		claimed_quests: [],
		seed: true,
		email_verified: true,
		rn_class: a.rn[0],
		rn_color: a.rn[1],
		rn_delay: a.rn[2]
	}));
}

type Seed = {
	author: number;
	category: string;
	title: string;
	body: string;
	votes: number;
	comments: number;
	views: number;
	hoursAgo: number;
	pinned?: boolean;
	media?: { type: 'image'; url: string; alt?: string }[];
};

const POSTS: Seed[] = [
	{
		author: 1,
		category: 'General',
		title: '6,000 Selenites Giveaway',
		body: 'To celebrate the season we are handing out 6,000 Selenites across the hub. Comment with your favourite opening of the year, one entry per account, closes Sunday at midnight UTC.',
		votes: 1842,
		comments: 412,
		views: 38210,
		hoursAgo: 30,
		pinned: true,
		media: [{ type: 'image', url: '/decorations/aurora_icicles.avif', alt: 'Giveaway banner' }]
	},
	{
		author: 2,
		category: 'General',
		title: 'To everyone who keeps the report queue clean: thank you',
		body: 'Moderation is a lot quieter when the room polices itself. If you see a spoiler without a tag, flag it instead of replying to it and we get to it faster.',
		votes: 964,
		comments: 118,
		views: 21040,
		hoursAgo: 52,
		pinned: true
	},
	{
		author: 5,
		category: 'General',
		title: 'Levels: what changed and what did not',
		body: 'XP still comes from watching, rating and posting. Daily claims cap at 250 and the streak multiplier resets after a missed day. Nothing else moved this patch.',
		votes: 731,
		comments: 96,
		views: 18420,
		hoursAgo: 70,
		pinned: true
	},
	{
		author: 6,
		category: 'News',
		title: 'Winter line-up is up on the schedule',
		body: 'Thirty-two simulcasts are on the weekly board now, with air times in your local zone. Set a reminder from any card and the bell will ping ten minutes before.',
		votes: 421,
		comments: 63,
		views: 9800,
		hoursAgo: 4
	},
	{
		author: 3,
		category: 'News',
		title: 'Subtitle renderer: faster cues, better fonts',
		body: 'Cues now arrive a beat earlier and the ASS styling survives the switch to full screen. If a show still looks off, drop the title in the replies.',
		votes: 288,
		comments: 41,
		views: 6410,
		hoursAgo: 9
	},
	{
		author: 7,
		category: 'Recommendations',
		title: 'Something with the pacing of a good thriller?',
		body: 'I want a show that respects a slow build but still lands a hook every episode. Twelve or twenty-four episodes, either is fine, dubs preferred but not required.',
		votes: 156,
		comments: 88,
		views: 5120,
		hoursAgo: 6
	},
	{
		author: 9,
		category: 'Recommendations',
		title: 'Comfort shows for a rainy weekend',
		body: 'Nothing with a war arc, nothing with a sad dog. Just warm slice of life with a soundtrack you would leave running in the background.',
		votes: 233,
		comments: 74,
		views: 7420,
		hoursAgo: 13
	},
	{
		author: 10,
		category: 'Recommendations',
		title: 'Best sports anime that is not about a team',
		body: 'Individual sport, personal rivalries, a training arc that actually changes the character. Bonus points for a coach who is not a secret monster.',
		votes: 97,
		comments: 52,
		views: 3980,
		hoursAgo: 20
	},
	{
		author: 4,
		category: 'Art & Media',
		title: 'Drew the rooftop scene from last week',
		body: 'Two hours in Procreate, mostly fighting the perspective. Palette lifted from the show so it sits next to a screenshot without clashing.',
		votes: 612,
		comments: 57,
		views: 12460,
		hoursAgo: 11,
		media: [{ type: 'image', url: '/decorations/dream_waves_blue.avif', alt: 'Fan art' }]
	},
	{
		author: 8,
		category: 'Art & Media',
		title: 'Wallpaper pack: 12 crops from this season',
		body: 'Desktop and phone sizes, no watermark, no cropping of faces. Free to use, credit is nice but not required.',
		votes: 344,
		comments: 29,
		views: 8110,
		hoursAgo: 26,
		media: [
			{ type: 'image', url: '/decorations/ambient_ripples_arctic.avif', alt: 'Wallpaper pack' }
		]
	},
	{
		author: 2,
		category: 'Discussion',
		title: 'Weekly discussion: the adaptation problem',
		body: 'What is the last adaptation that improved on its source, and what did it change? Spoilers behind tags, chapter numbers welcome.',
		votes: 508,
		comments: 231,
		views: 15920,
		hoursAgo: 2
	},
	{
		author: 1,
		category: 'Discussion',
		title: 'Do long-running shows deserve a rewatch score?',
		body: 'A 400 episode show and a 12 episode show both get one number. Is that fair, or should the list split by season?',
		votes: 189,
		comments: 97,
		views: 6180,
		hoursAgo: 17
	},
	{
		author: 3,
		category: 'Discussion',
		title: 'Subtitle timing: who is right about the three frame offset?',
		body: 'Two releases of the same episode, one reads early and one reads late. Same source file. Curious what the encoder crowd thinks.',
		votes: 74,
		comments: 44,
		views: 2410,
		hoursAgo: 33
	},
	{
		author: 9,
		category: 'Help & Support',
		title: 'Player drops to 480p on a second monitor',
		body: 'Laptop handles 1080p fine on the built-in panel, but the moment I drag the window to the external display the quality drops and stays there. Anyone seen this?',
		votes: 41,
		comments: 26,
		views: 1890,
		hoursAgo: 5
	},
	{
		author: 10,
		category: 'Help & Support',
		title: 'Progress is not syncing between phone and desktop',
		body: 'Watched six episodes on the train, the desktop still shows two. Same account, both signed in. Anything I should clear first?',
		votes: 33,
		comments: 19,
		views: 1420,
		hoursAgo: 14
	},
	{
		author: 8,
		category: 'Help & Support',
		title: 'How do I hide a title from continue watching?',
		body: 'Dropped a show two seasons in and it still sits at the top of the row. I would rather not remove it from my list entirely.',
		votes: 58,
		comments: 21,
		views: 2210,
		hoursAgo: 24
	},
	{
		author: 4,
		category: 'Help & Support',
		title: 'Daily claim did not register',
		body: 'Claimed just after midnight, the counter reset but the balance did not move. Refresh did nothing, signing out and back in fixed it once.',
		votes: 27,
		comments: 15,
		views: 1180,
		hoursAgo: 39
	},
	{
		author: 7,
		category: 'Feedback',
		title: 'The search page needs a studio filter',
		body: 'Year and genre are there, but I keep wanting to search by studio. A short list would be enough, even if it only covers the big ones.',
		votes: 112,
		comments: 34,
		views: 3620,
		hoursAgo: 8
	},
	{
		author: 5,
		category: 'Feedback',
		title: 'Dark mode contrast on the schedule board',
		body: 'The muted text on the empty cells is nearly invisible at night. Two shades lighter and it would read fine without shouting.',
		votes: 86,
		comments: 18,
		views: 2740,
		hoursAgo: 29
	},
	{
		author: 6,
		category: 'Feedback',
		title: 'Please keep the keyboard shortcuts documented',
		body: 'The player shortcuts are great but I only found them by accident. A small cheatsheet in the watch page footer would go a long way.',
		votes: 64,
		comments: 12,
		views: 1930,
		hoursAgo: 45
	},
	{
		author: 3,
		category: 'General',
		title: 'What is the oldest show in your list?',
		body: 'Mine is from 1986 and it holds up better than I expected. Curious how far back the room goes.',
		votes: 143,
		comments: 66,
		views: 4820,
		hoursAgo: 22
	},
	{
		author: 8,
		category: 'General',
		title: 'Small thing that made me stay: the watch page remembers my server',
		body: 'It is a tiny detail, but not having to pick the same source every episode is the reason I keep coming back here over the alternatives.',
		votes: 205,
		comments: 31,
		views: 5890,
		hoursAgo: 36
	},
	{
		author: 10,
		category: 'Recommendations',
		title: 'Anything with a genuinely good dub this year?',
		body: 'Not looking for a debate, just a list. Bonus if the dub keeps the honourifics out without losing the jokes.',
		votes: 119,
		comments: 61,
		views: 4310,
		hoursAgo: 47
	},
	{
		author: 9,
		category: 'Art & Media',
		title: 'Opening of the season, ranked by how often I rewatched it',
		body: 'Not a quality ranking, a honesty ranking. Number one is on loop while I work.',
		votes: 276,
		comments: 48,
		views: 7140,
		hoursAgo: 58
	},
	{
		author: 4,
		category: 'Discussion',
		title: 'Spoiler policy: how long is long enough?',
		body: 'A week feels short for a weekly show and long for a binge drop. Would a per-title rule be clearer than one site-wide number?',
		votes: 98,
		comments: 53,
		views: 3260,
		hoursAgo: 62
	},
	{
		author: 6,
		category: 'Help & Support',
		title: 'Notifications stopped after I changed my email',
		body: 'Confirmed the new address, but episode alerts went quiet. Is there a separate toggle for the mail side?',
		votes: 22,
		comments: 11,
		views: 890,
		hoursAgo: 68
	},
	{
		author: 7,
		category: 'News',
		title: 'Requests board is open again',
		body: 'Duplicate detection is stricter now, so search before you post. Anything already accepted moves to the planned column within a day.',
		votes: 156,
		comments: 27,
		views: 5120,
		hoursAgo: 76
	}
];

/** Category totals as the live hub shows them; the fixture feed only carries a slice. */
export const POST_TOTALS: Record<string, number> = {
	General: 15_200,
	News: 114,
	Recommendations: 870,
	'Art & Media': 166,
	Discussion: 1_300,
	'Help & Support': 601,
	Feedback: 419
};

const CATEGORY_IDS: Record<string, number> = {
	General: 1,
	News: 2,
	Recommendations: 3,
	'Art & Media': 4,
	Discussion: 5,
	'Help & Support': 6,
	Feedback: 7
};

const slugify = (title: string) =>
	title
		.toLowerCase()
		.replace(/[^\w\s-]/g, '')
		.trim()
		.replace(/\s+/g, '-')
		.slice(0, 64);

export function seedCommunityPosts(): Post[] {
	const now = Date.now();
	return POSTS.map((p, i) => {
		const author = AUTHORS[p.author - 1];
		const created = new Date(now - p.hoursAgo * 3_600_000).toISOString();
		return {
			id: `post-${i + 1}`,
			title: p.title,
			content: p.body,
			category: p.category,
			category_id: CATEGORY_IDS[p.category] ?? 1,
			flair: p.pinned ? 'Pinned' : '',
			user_id: `author-${p.author}`,
			votes: p.votes,
			comments: p.comments,
			views: p.views,
			created_at: created,
			pinned: Boolean(p.pinned),
			locked: false,
			spoiler: false,
			slug: slugify(p.title),
			media: p.media,
			author_hint: author.username
		} as Post;
	});
}
