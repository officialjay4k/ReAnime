// Generated from ch.4kun.top/community (scrape at .intel/tmp/up_community_posts.json).
// Regenerate with .intel/tmp/gen_seed.py rather than editing by hand.
import type { User } from './db';

export interface SeedPost {
	title: string;
	content?: string;
	content_html?: string;
	category: string;
	flair: string;
	author: string;
	cover?: string | null;
	votes: number;
	comments: number;
	views: number;
	created_at: string;
	pinned: boolean;
}

export interface SeedAuthor extends Partial<User> {
	username: string;
	display_name: string;
	pfp: string;
	avatarFrame: string;
	level: number;
	rn_class: string;
	rn_color: string;
	rn_delay: string;
	rt_class: string;
	rt_color: string;
	rt_delay: string;
	rt_title: string;
}

export const seedAuthors: SeedAuthor[] = [
	{
		username: 'Itadorii',
		display_name: '𝖸υʝꪱᜒ',
		pfp: '',
		avatarFrame: '',
		level: 1,
		rn_class: 'rn rn-th rn-th-snowfall',
		rn_color: '#93c5fd',
		rn_delay: '-2750ms',
		rt_class: '',
		rt_color: '',
		rt_delay: '',
		rt_title: ''
	},
	{
		username: 'Juviette',
		display_name: '‧˚꒰🌸୭ Asuna ˚. ᵎᵎ',
		pfp: '',
		avatarFrame: '',
		level: 1,
		rn_class: 'rn rn-th rn-th-sakura',
		rn_color: '#f472b6',
		rn_delay: '-2800ms',
		rt_class: '',
		rt_color: '',
		rt_delay: '',
		rt_title: ''
	},
	{
		username: 'Kmax',
		display_name: 'u/Kmax',
		pfp: '',
		avatarFrame: '',
		level: 1,
		rn_class: 'rn rn-th rn-th-moonlit',
		rn_color: '#c7d2fe',
		rn_delay: '-2875ms',
		rt_class: '',
		rt_color: '',
		rt_delay: '',
		rt_title: ''
	},
	{
		username: 'Natsu103',
		display_name: '🎄Naughty_Natsu103🎄',
		pfp: '',
		avatarFrame: '',
		level: 1,
		rn_class: 'rn rn-th rn-th-starfall',
		rn_color: '#7dd3fc',
		rn_delay: '-600ms',
		rt_class: '',
		rt_color: '',
		rt_delay: '',
		rt_title: ''
	},
	{
		username: 'nyapaso',
		display_name: 'ϐׁׅ֒υׁׅꪀׁׅ',
		pfp: 'https://static.anicdn.cc/uploads/nyapaso.png?t=1797204734773',
		avatarFrame: 'https://static.anicdn.cc/avatar-decorations/sm/angry.avif',
		level: 8,
		rn_class: 'rn rn-th rn-th-peach',
		rn_color: '#fb9a8a',
		rn_delay: '-2225ms',
		rt_class: 'rt rt-basic',
		rt_color: '#a3e635',
		rt_delay: '-6700ms',
		rt_title: 'Level 8'
	},
	{
		username: 'Juichiro',
		display_name: 'Juichiro',
		pfp: 'https://s4.anilist.co/file/anilistcdn/user/avatar/large/b7414681-qOvJxdVhAkv6.jpg',
		avatarFrame: '',
		level: 44,
		rn_class: 'rn rn-platinum',
		rn_color: '#14b8a6',
		rn_delay: '-3275ms',
		rt_class: 'rt rt-platinum rt-on',
		rt_color: '#14b8a6',
		rt_delay: '-700ms',
		rt_title: 'Platinum rank · Level 44'
	},
	{
		username: 'starthey',
		display_name: '˚₊‧꒰აリヴァイ໒꒱ ‧₊˚',
		pfp: 'https://static.anicdn.cc/uploads/starthey.png?t=1797368050182',
		avatarFrame: 'https://static.anicdn.cc/avatar-decorations/sm/aurora_ice_fox.avif',
		level: 76,
		rn_class: 'rn rn-th rn-th-snowfall',
		rn_color: '#93c5fd',
		rn_delay: '-2250ms',
		rt_class: 'rt rt-diamond',
		rt_color: '#d946ef',
		rt_delay: '-6200ms',
		rt_title: 'Diamond rank · Level 76'
	},
	{
		username: 'BigE',
		display_name: 'Mommy Rangiku',
		pfp: 'https://static.anicdn.cc/uploads/BigE.png?t=1797246301425',
		avatarFrame: 'https://static.anicdn.cc/avatar-decorations/sm/snow_leopard.avif',
		level: 37,
		rn_class: 'rn rn-th rn-th-snowfall',
		rn_color: '#93c5fd',
		rn_delay: '-3250ms',
		rt_class: 'rt rt-gold',
		rt_color: '#eab308',
		rt_delay: '-5000ms',
		rt_title: 'Gold rank · Level 37'
	},
	{
		username: 'Nymio',
		display_name: 'ℛ⋆ꗃ',
		pfp: 'https://static.anicdn.cc/uploads/Nymio.png?t=1796950158640',
		avatarFrame: 'https://static.anicdn.cc/avatar-decorations/sm/ambient_ripples_arctic.avif',
		level: 80,
		rn_class: 'rn rn-th rn-th-starfall',
		rn_color: '#7dd3fc',
		rn_delay: '-3800ms',
		rt_class: 'rt rt-radiant',
		rt_color: '#fbbf24',
		rt_delay: '-6400ms',
		rt_title: 'Radiant rank · Level 80'
	},
	{
		username: 't4ymull134',
		display_name: 'Floch Forster',
		pfp: 'https://static.anicdn.cc/uploads/t4ymull134.gif?t=1796416866937',
		avatarFrame: 'https://static.anicdn.cc/avatar-decorations/sm/dream_waves_green.avif',
		level: 44,
		rn_class: 'rn rn-th rn-th-carbon',
		rn_color: '#cbd5e1',
		rn_delay: '-2525ms',
		rt_class: 'rt rt-platinum',
		rt_color: '#14b8a6',
		rt_delay: '-10100ms',
		rt_title: 'Platinum rank · Level 44'
	},
	{
		username: 'antor0022',
		display_name: 'antor0022',
		pfp: 'https://static.anicdn.cc/uploads/antor0022.png?t=1797370854887',
		avatarFrame: '',
		level: 76,
		rn_class: 'rn rn-diamond',
		rn_color: '#d946ef',
		rn_delay: '-3450ms',
		rt_class: 'rt rt-diamond',
		rt_color: '#d946ef',
		rt_delay: '-8600ms',
		rt_title: 'Diamond rank · Level 76'
	},
	{
		username: 'ledon',
		display_name: 'ledon',
		pfp: 'https://static.anicdn.cc/uploads/ledon.png?t=1795158305773',
		avatarFrame: 'https://static.anicdn.cc/avatar-decorations/sm/malefic_crown.avif',
		level: 59,
		rn_class: 'rn rn-th rn-th-royal rn-molten',
		rn_color: '#fbbf24',
		rn_delay: '-250ms',
		rt_class: 'rt rt-emerald',
		rt_color: '#10b981',
		rt_delay: '-7900ms',
		rt_title: 'Emerald rank · Level 59'
	},
	{
		username: 'MLUFFY',
		display_name: '꧁♛𝓓𝓪𝓷𝓽𝓮♛꧂',
		pfp: 'https://static.anicdn.cc/uploads/Dante4life.png?t=1795977599674',
		avatarFrame: 'https://static.anicdn.cc/avatar-decorations/sm/dusk_and_dawn.avif',
		level: 80,
		rn_class: 'rn rn-th rn-th-crimson rn-molten',
		rn_color: '#ef4444',
		rn_delay: '-50ms',
		rt_class: 'rt rt-radiant',
		rt_color: '#fbbf24',
		rt_delay: '-3500ms',
		rt_title: 'Radiant rank · Level 80'
	}
];

export const seedPosts: SeedPost[] = [
	{
		title: '6,000 Selenites Giveaway! 🙌',
		category: 'General',
		flair: 'Pinned',
		author: 'Itadorii',
		cover: 'https://i.pinimg.com/originals/f2/85/24/f285247dbb9f68803c1c386b6aee7631.gif',
		votes: 0,
		comments: 0,
		views: 0,
		created_at: '2026-12-10T12:00:00.000Z',
		pinned: true
	},
	{
		title: 'To all the mature ppl who have working brains:',
		category: 'General',
		flair: 'Pinned',
		author: 'Juviette',
		cover:
			'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20600%20400%22%3E%3Crect%20width%3D%22600%22%20height%3D%22400%22%20fill%3D%22%231a1a1a%22%2F%3E%3Ctext%20x%3D%22300%22%20y%3D%22200%22%20fill%3D%22%23666%22%20font-family%3D%22Arial%2CHelvetica%2Csans-serif%22%20font-size%3D%2220%22%20font-weight%3D%22700%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3ETo%20all%20the%20mature%20ppl%20who%20have%20working%20brains%3A%3C%2Ftext%3E%3C%2Fsvg%3E',
		votes: 0,
		comments: 0,
		views: 0,
		created_at: '2026-12-10T12:00:00.000Z',
		pinned: true
	},
	{
		title: 'Ok No more Levels',
		category: 'General',
		flair: 'Pinned',
		author: 'Kmax',
		cover:
			'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20600%20400%22%3E%3Crect%20width%3D%22600%22%20height%3D%22400%22%20fill%3D%22%231a1a1a%22%2F%3E%3Ctext%20x%3D%22300%22%20y%3D%22200%22%20fill%3D%22%23666%22%20font-family%3D%22Arial%2CHelvetica%2Csans-serif%22%20font-size%3D%2244%22%20font-weight%3D%22700%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3EOk%20No%20more%20Levels%3C%2Ftext%3E%3C%2Fsvg%3E',
		votes: 0,
		comments: 0,
		views: 0,
		created_at: '2026-12-10T12:00:00.000Z',
		pinned: true
	},
	{
		title: '[USA users only]Loading issues for Comcast , Charter,Spectrum  Users',
		category: 'News',
		flair: 'Pinned',
		author: 'Kmax',
		cover:
			'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20600%20400%22%3E%3Crect%20width%3D%22600%22%20height%3D%22400%22%20fill%3D%22%231a1a1a%22%2F%3E%3Ctext%20x%3D%22300%22%20y%3D%22200%22%20fill%3D%22%23666%22%20font-family%3D%22Arial%2CHelvetica%2Csans-serif%22%20font-size%3D%2219%22%20font-weight%3D%22700%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3E%5BUSA%20users%20only%5DLoading%20issues%20for%20Comcast%20%2C%20Ch%E2%80%A6%3C%2Ftext%3E%3C%2Fsvg%3E',
		votes: 0,
		comments: 0,
		views: 0,
		created_at: '2026-12-10T12:00:00.000Z',
		pinned: true
	},
	{
		title: 'Reanime Art Event!',
		category: 'Art & Media',
		flair: 'Pinned',
		author: 'Natsu103',
		cover:
			'data:image/svg+xml,%3Csvg%20xmlns%3D%22http%3A%2F%2Fwww.w3.org%2F2000%2Fsvg%22%20viewBox%3D%220%200%20600%20400%22%3E%3Crect%20width%3D%22600%22%20height%3D%22400%22%20fill%3D%22%231a1a1a%22%2F%3E%3Ctext%20x%3D%22300%22%20y%3D%22200%22%20fill%3D%22%23666%22%20font-family%3D%22Arial%2CHelvetica%2Csans-serif%22%20font-size%3D%2244%22%20font-weight%3D%22700%22%20text-anchor%3D%22middle%22%20dominant-baseline%3D%22middle%22%3EReanime%20Art%20Event!%3C%2Ftext%3E%3C%2Fsvg%3E',
		votes: 0,
		comments: 0,
		views: 0,
		created_at: '2026-12-10T12:00:00.000Z',
		pinned: true
	},
	{
		title: 'This website should seriously add dms.',
		content:
			'I know this website is strict about chatting and what you say, but maybe dms? Yes, ik u cant mods and such cant monitor those things, but it would be a very  nice suggestion and make everything 10x easier for everyone!! \n\nTired of talking to my friends through my community post comments..  ;( \n\n**HEAR US OUT ON THIS IDEA!!! **',
		content_html:
			'<p>I know this website is strict about chatting and what you say, but maybe dms? Yes, ik u cant mods and such cant monitor those things, but it would be a very  nice suggestion and make everything 10x easier for everyone!! </p>\n<p>Tired of talking to my friends through my community post comments..  ;( </p>\n<p>**HEAR US OUT ON THIS IDEA!!! **</p>\n',
		category: 'Discussion',
		flair: 'Discussion',
		author: 'nyapaso',
		votes: 5,
		comments: 5,
		views: 305,
		created_at: '2026-12-16T23:21:12.226874Z',
		pinned: false
	},
	{
		title: 'Community discussion tab?',
		content:
			'Maybe admins could add a community discussion tab under upcoming anime. I am curious to hear what others have to say.',
		content_html:
			'<p>Maybe admins could add a community discussion tab under upcoming anime. I am curious to hear what others have to say.</p>\n',
		category: 'Discussion',
		flair: 'Discussion',
		author: 'Juichiro',
		votes: 1,
		comments: 0,
		views: 157,
		created_at: '2026-12-16T23:10:12.226913Z',
		pinned: false
	},
	{
		title: '25 days of anime xmas. Day 16',
		content: "Today's character: Gojo from Jujutsu Kaisen",
		content_html: "<p>Today's character: Gojo from Jujutsu Kaisen</p>\n",
		category: 'Discussion',
		flair: 'Discussion',
		author: 'starthey',
		votes: 4,
		comments: 1,
		views: 268,
		created_at: '2026-12-16T23:02:12.226931Z',
		pinned: false
	},
	{
		title: 'Adding a christmas themed background....',
		content:
			"Day 6 of the 7-days series (it should have been day 7 but fk my inconsistency) of improving my art for the competition as YOU ALL DEMAND\n\nAs you all decided not to add furry tail and furry ears, here we are.....\nI had to add a Christmas background image as you all said and i have added 2 of them for now, choose whichever you like....\n\nPersonally i like the 1st one more but it's upto y'all to decide......\n\n(PLEASE UPVOTE THIS POST IF U LIKED MY ART AND COMMENT YOUR THOUGHTS ON THIS)",
		content_html:
			"<p>Day 6 of the 7-days series (it should have been day 7 but fk my inconsistency) of improving my art for the competition as <strong>YOU ALL DEMAND</strong></p>\n<p>As you all decided not to add furry tail and furry ears, here we are.....<br>I had to add a Christmas background image as you all said and i have added 2 of them for now, choose whichever you like....</p>\n<p>Personally i like the 1st one more but it's upto y'all to decide......</p>\n<p><strong>(PLEASE UPVOTE THIS POST IF U LIKED MY ART AND COMMENT YOUR THOUGHTS ON THIS)</strong></p>\n",
		category: 'Discussion',
		flair: 'Discussion',
		author: 'BigE',
		votes: 10,
		comments: 7,
		views: 490,
		created_at: '2026-12-16T23:02:12.226954Z',
		pinned: false
	},
	{
		title: 'Next year',
		content:
			'Ngl I hope they cook the anime adaptation of world after the fall and sss class revival hunter just like overgeared\nI cant wait for my fav manawh to an anime adaptation then and even cant forget the goat orv who was supposed to release next year but got delayed to 2028 sadly but it finee\nSo happy you and excited for it 😊 ☺️',
		content_html:
			'<p>Ngl I hope they cook the anime adaptation of world after the fall and sss class revival hunter just like overgeared<br>I cant wait for my fav manawh to an anime adaptation then and even cant forget the goat orv who was supposed to release next year but got delayed to 2028 sadly but it finee<br>So happy you and excited for it 😊 ☺️ </p>\n',
		category: 'Discussion',
		flair: 'Discussion',
		author: 'Nymio',
		votes: 1,
		comments: 1,
		views: 157,
		created_at: '2026-12-16T23:02:12.226987Z',
		pinned: false
	},
	{
		title: 'What is the most tuffest and iconic villain group in all of anime?',
		category: 'Discussion',
		flair: 'Discussion',
		author: 't4ymull134',
		votes: 2,
		comments: 1,
		views: 194,
		created_at: '2026-12-16T22:02:12.226998Z',
		pinned: false
	},
	{
		title: 'Has anyone seen  bastard, heavy metal?',
		content:
			'Its a pretty niche community, and ever time i talk about it people look at me like im crazy.. its pretty rare-ish to find other anime sites who have this anime , since bastard is one of my all time favorites to rewatch! Anyways, Has anyone seen the anime? I was obsessed with it back in 2022-2025. \n\nIf u havent, but u like action animes with a shit ton of fan service, then this is for you. ENJOY!',
		content_html:
			'<p>Its a pretty niche community, and ever time i talk about it people look at me like im crazy.. its pretty rare-ish to find other anime sites who have this anime , since bastard is one of my all time favorites to rewatch! Anyways, Has anyone seen the anime? I was obsessed with it back in 2022-2025. </p>\n<p>If u havent, but u like action animes with a shit ton of fan service, then this is for you. ENJOY! </p>\n',
		category: 'Discussion',
		flair: 'Discussion',
		author: 'nyapaso',
		votes: 3,
		comments: 0,
		views: 231,
		created_at: '2026-12-16T22:02:12.227017Z',
		pinned: false
	},
	{
		title: 'Anime recommendation',
		content:
			'Is there anyone here who watch "Dark Gathering" ?\nI\'m planning to watch this anime!! 😃',
		content_html:
			'<p>Is there anyone here who watch "Dark Gathering" ?<br>I\'m planning to watch this anime!! 😃</p>\n',
		category: 'Discussion',
		flair: 'Discussion',
		author: 'antor0022',
		votes: 2,
		comments: 2,
		views: 194,
		created_at: '2026-12-16T22:02:12.227032Z',
		pinned: false
	},
	{
		title: 'EXAMS',
		content:
			'guy the punishment has came apon me bro just studied for 2h! just reading the English questions makes my head hurt I am sooo cooked for English!!!!!',
		content_html:
			'<p>guy the punishment has came apon me bro just studied for 2h! just reading the English questions makes my head hurt I am sooo cooked for English!!!!!</p>\n',
		category: 'Discussion',
		flair: 'Discussion',
		author: 'ledon',
		votes: 6,
		comments: 3,
		views: 342,
		created_at: '2026-12-16T22:02:12.227044Z',
		pinned: false
	},
	{
		title: 'When does the week starts in the leaderboard',
		content:
			'If anyone has the answer to this pls twll us so we can know i want know soo i can show up in the leaderboard and i want to try top 3',
		content_html:
			'<p>If anyone has the answer to this pls twll us so we can know i want know soo i can show up in the leaderboard and i want to try top 3</p>\n',
		category: 'Discussion',
		flair: 'Discussion',
		author: 'MLUFFY',
		votes: 4,
		comments: 5,
		views: 268,
		created_at: '2026-12-16T22:02:12.227059Z',
		pinned: false
	}
];
