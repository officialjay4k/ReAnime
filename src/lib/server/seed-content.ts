import { db, levelFromXp, type DB, type Post, type User } from './db';
import { searchCatalog } from './search-catalog';

const HOUR = 3600_000;
const ago = (hours: number) => new Date(Date.now() - hours * HOUR).toISOString();

const PEOPLE: Array<{ username: string; display: string; xp: number; bio: string }> = [
	{
		username: 'kitsune',
		display: 'Kitsune',
		xp: 222_000,
		bio: 'Seasonal completionist. Subs over dubs.'
	},
	{
		username: 'zanacha',
		display: 'Zanacha',
		xp: 198_400,
		bio: 'Rewatching everything I rated 9+.'
	},
	{ username: 'toyin', display: 'Toyin', xp: 171_250, bio: 'Manga reader, spoiler tagger.' },
	{ username: 'rin', display: 'Rin', xp: 120_900, bio: 'Fight scenes and good soundtracks.' },
	{ username: 'kmax', display: 'Kmax', xp: 98_100, bio: 'Weekly schedule watcher.' },
	{ username: 'stanwuzhre', display: 'Stan', xp: 76_500, bio: 'Giveaway enjoyer.' },
	{ username: 'natsu', display: 'Natsu', xp: 54_300, bio: 'Shounen only, sorry.' },
	{ username: 'ferrari', display: 'Ferrari', xp: 31_700, bio: 'Here for the OPs.' }
];

const POSTS: Array<{
	title: string;
	content: string;
	flair: string;
	category: string;
	votes: number;
	comments: number;
	hours: number;
	by: number;
}> = [
	{
		title: 'What are you watching this season?',
		content: 'Drop your three shows and one you dropped. I need something to fill Tuesday.',
		flair: 'Discussion',
		category: 'General',
		votes: 412,
		comments: 88,
		hours: 2,
		by: 0
	},
	{
		title: 'Best fight choreography of the year',
		content: 'Not the flashiest, the best staged. Frame-by-frame readable fights only.',
		flair: 'Discussion',
		category: 'General',
		votes: 268,
		comments: 41,
		hours: 5,
		by: 3
	},
	{
		title: 'Subtitle timing on the new episodes',
		content: 'A few lines drift by about 300 ms after the halfway mark. Anyone else seeing it?',
		flair: 'Bug',
		category: 'Support',
		votes: 96,
		comments: 17,
		hours: 9,
		by: 4
	},
	{
		title: 'Request thread: shows that never got a second season',
		content: 'Post the one you keep requesting. Maybe the queue listens.',
		flair: 'Request',
		category: 'General',
		votes: 731,
		comments: 203,
		hours: 14,
		by: 1
	},
	{
		title: 'Soundtrack of the week',
		content: 'One track, no context. I will guess the show.',
		flair: 'Music',
		category: 'General',
		votes: 154,
		comments: 62,
		hours: 20,
		by: 2
	},
	{
		title: 'Manga readers: how faithful is the adaptation?',
		content: 'Spoiler-tagged comparisons only, please.',
		flair: 'Spoilers',
		category: 'General',
		votes: 118,
		comments: 34,
		hours: 26,
		by: 5
	},
	{
		title: 'Your level and what it got you',
		content: 'Curious how far the frames go. Screenshots welcome.',
		flair: 'Meta',
		category: 'General',
		votes: 87,
		comments: 29,
		hours: 33,
		by: 6
	},
	{
		title: 'Watch party for the finale?',
		content: 'Thinking 21:00 CET, room opens 20:45. Reply if you are in.',
		flair: 'Party',
		category: 'General',
		votes: 63,
		comments: 22,
		hours: 40,
		by: 7
	}
];

/** Content a fresh deploy needs so no board renders empty. */
function seedBoards(store: DB): void {
	const users: User[] = PEOPLE.map(
		(person, index) =>
			({
				id: `seed-${index + 1}`,
				username: person.username,
				email: `${person.username}@example.invalid`,
				password: '',
				role: 'user' as const,
				created_at: ago(24 * (30 + index)),
				xp: person.xp,
				level: levelFromXp(person.xp).level,
				selenite: Math.round(person.xp / 40),
				pfp: '',
				banner: '',
				bio: person.bio,
				display_name: person.display,
				avatarFrame: index % 3 === 0 ? 'frame-gold' : '',
				nameplate: '',
				profileEffect: '',
				title: '',
				isPrivate: false,
				showOnlineStatus: true,
				seed: true
			}) as unknown as User
	);
	store.users.push(...users);

	const posts: Post[] = POSTS.map(
		(post, index) =>
			({
				id: `seed-post-${index + 1}`,
				title: post.title,
				content: post.content,
				category: post.category,
				category_id: post.category === 'Support' ? 2 : 1,
				flair: post.flair,
				user_id: users[post.by].id,
				votes: post.votes,
				comments: post.comments,
				views: post.votes * 37,
				created_at: ago(post.hours),
				pinned: index === 0,
				locked: false,
				spoiler: post.flair === 'Spoilers',
				hidden: false
			}) as unknown as Post
	);
	store.posts.push(...posts);

	// A queue with a few members per title: real rows, so ranks and counts agree.
	const requestable = searchCatalog()
		.anime.filter((a) => a.can_request)
		.sort((a, b) => b.popularity - a.popularity)
		.slice(0, 14);
	requestable.forEach((anime, index) => {
		const backers = 3 + ((index * 5) % 7);
		for (let slot = 0; slot < backers; slot += 1) {
			store.requests.push({
				id: `seed-req-${index + 1}-${slot + 1}`,
				user_id: `seed-${(slot % PEOPLE.length) + 1}`,
				anime_id: anime.anime_id,
				anilist_id: anime.anilist_id,
				title: anime.title.english || anime.title.romaji,
				cover: anime.cover_image.large,
				format: anime.format,
				year: anime.season_year,
				status: 'PENDING',
				created_at: ago(6 + index * 7 + slot)
			});
		}
	});
}

function seedRooms(store: DB): void {
	const users = store.users.filter((u) => u.id.startsWith('seed-'));
	const watchable = searchCatalog()
		.anime.filter((a) => a.can_watch)
		.sort((a, b) => b.popularity - a.popularity)
		.slice(0, 4);
	const ROOM_PLAN = [
		{
			name: 'Season finale, no spoilers',
			status: 'live' as const,
			viewers: 12,
			hours: 4,
			duration: 104,
			ep: '15'
		},
		{
			name: 'First-timer watch, blind reactions',
			status: 'live' as const,
			viewers: 5,
			hours: 6,
			duration: 24,
			ep: '1'
		},
		{
			name: 'Rewatch: the good arc',
			status: 'waiting' as const,
			viewers: 2,
			hours: 9,
			duration: 24,
			ep: '7'
		}
	];
	ROOM_PLAN.forEach((plan, index) => {
		const anime = watchable[index];
		const host = users[index];
		if (!anime || !host) return;
		store.rooms.push({
			id: `seed-room-${index + 1}`,
			slug: `seed-room-${index + 1}`,
			name: plan.name,
			host_id: host.id,
			anime_id: anime.anime_id,
			episode_id: plan.ep,
			is_public: true,
			password: null,
			participants: plan.viewers,
			created_at: ago(plan.hours),
			status: plan.status,
			duration: plan.duration,
			host_name: host.username
		});
	});
}

/** Content a fresh deploy needs so no board or lobby renders empty. */
export function ensureContent(): void {
	// The site starts empty on purpose: content comes from members, not from us.
	if (process.env.SEED_CONTENT !== '1') return;
	const store = db();
	if (store.posts.length === 0) seedBoards(store);
	if (store.rooms.length === 0) seedRooms(store);
}
