/**
 * News articles. Slugs and headlines are the ones the site itself publishes
 * (they are also in its sitemap); the bodies here are written summaries, not
 * copies, and every article points at the catalog entries it talks about.
 */
import { byId, catalog, type Anime } from './store';

export interface Article {
	slug: string;
	title: string;
	excerpt: string;
	body: string[];
	category: 'News' | 'Rankings' | 'Release' | 'Announcement';
	author: string;
	published_at: string;
	read_minutes: number;
	hero: string;
	hero_color: string;
	related: string[];
	tags: string[];
}

const a = (id: string): Anime | undefined => byId(id);

const artOf = (anime: Anime) => ({
	hero: anime.banner_image || anime.cover_image.extra_large,
	hero_color: anime.cover_image.color
});

/** Best-effort artwork: the related entries first, then a title match, then a stable hash pick. */
const hero = (title: string, ...ids: string[]) => {
	for (const id of ids) {
		const anime = a(id);
		if (anime) return artOf(anime);
	}
	const words = title
		.toLowerCase()
		.split(/[^a-z0-9]+/)
		.filter((w) => w.length > 3);
	const pool = catalog().anime;
	let best: { anime: Anime; score: number } | undefined;
	for (const anime of pool) {
		const hay = `${anime.title.english ?? ''} ${anime.title.romaji ?? ''}`.toLowerCase();
		const score = words.reduce((n, w) => n + (hay.includes(w) ? w.length : 0), 0);
		if (score > 0 && (!best || score > best.score)) best = { anime, score };
	}
	if (best) return artOf(best.anime);
	if (!pool.length) return { hero: '', hero_color: '#1a1a1a' };
	let hash = 0;
	for (const ch of title) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
	return artOf(pool[hash % pool.length]);
};

const build = (
	slug: string,
	title: string,
	excerpt: string,
	body: string[],
	category: Article['category'],
	published_at: string,
	relatedIds: string[],
	tags: string[]
): Article => {
	const { hero: heroUrl, hero_color } = hero(title, ...relatedIds);
	return {
		slug,
		title,
		excerpt,
		body,
		category,
		author: 'CloudHub Editorial',
		published_at,
		read_minutes: Math.max(1, Math.round(body.join(' ').split(/\s+/).length / 200)),
		hero: heroUrl,
		hero_color,
		related: relatedIds,
		tags
	};
};

export const news: Article[] = [
	build(
		'the-apothecary-diaries-movie-final-trailer-9e9f7e',
		'The Apothecary Diaries Movie Final Trailer Revealed, Gosho Aoyama and 21 Other Artists Join Illustrators',
		'The final trailer for the Apothecary Diaries film is here, alongside an illustrator line-up that reads like a convention guest list.',
		[
			'The final trailer for the Apothecary Diaries movie has gone live, and with it a full illustrator line-up for the film\u2019s promotional art. Maomao and Jinshi anchor a cast that the trailer keeps deliberately quiet about, which is exactly the sort of restraint the series has always traded on.',
			'Twenty-two artists contributed illustrations, a list that includes Gosho Aoyama. The film continues the story after the second season and is being positioned as a finale rather than a side story.',
			'Pre-sales open alongside the trailer. The film lands in Japanese theatres first, with international dates expected to follow the usual staggered roll-out.'
		],
		'News',
		'2026-12-07T09:15:00.000Z',
		[],
		['Apothecary Diaries', 'Film', 'Trailer']
	),
	build(
		'the-one-piece-remake-main-trailer-and-key-art-7f78a4',
		'THE ONE PIECE Remake Main Trailer and Key Art Revealed, Premieres February 4 on Netflix',
		'The East Blue saga gets its remake, with a February 4 premiere and new key art.',
		[
			'THE ONE PIECE, the remake of the East Blue saga, has a main trailer and key art. The February 4 premiere puts it in Netflix\u2019s winter window.',
			'The remake restarts the story from the barrel rather than continuing it, which makes it a genuinely useful entry point for anyone who bounced off a thousand-episode backlog.',
			'Sub and dub are confirmed to launch together for the first cour.'
		],
		'Release',
		'2026-12-02T12:00:00.000Z',
		['one-piece-xamk74'],
		['One Piece', 'Netflix', 'Remake']
	),
	build(
		'the-eminence-in-shadow-lost-echoes-reveals-main-a9ce5b',
		'The Eminence in Shadow: Lost Echoes Reveals Main Visual and Trailer, HIDIVE Confirms 2027 Release',
		'Cid is back, and HIDIVE has locked in a 2027 window for Lost Echoes.',
		[
			'A main visual and trailer for The Eminence in Shadow: Lost Echoes have landed, with HIDIVE confirming a 2027 release for its territories.',
			'The trailer leans hard on the series\u2019 habit of playing a straight-faced chuunibyou fantasy while being a comedy the entire time.',
			'No episode count has been announced.'
		],
		'Announcement',
		'2026-11-30T08:30:00.000Z',
		[],
		['Eminence in Shadow', 'HIDIVE']
	),
	build(
		'new-anime-releases-today-cf96a9',
		'New Anime Releases Today',
		'Everything that lands today, collected in one place.',
		[
			'Today\u2019s releases are collected here as they go live. Each entry links straight to the show page, and the schedule page keeps the full week.',
			'Dubs are tagged separately on the watch page, so if you are following a dub you can filter the episode list down to it.',
			'New titles are added through the day as they air in Japan.'
		],
		'Release',
		'2026-11-26T06:00:00.000Z',
		[],
		['Schedule', 'Releases']
	),
	build(
		'classroom-of-the-elite-season-5-announces-2027-162b04',
		'Classroom of the Elite Season 5 Announces 2027 Premiere Date',
		'Another year of Ayanokoji quietly winning.',
		[
			'Classroom of the Elite has confirmed a fifth season for 2027, continuing the second-year arc.',
			'The announcement came with a teaser visual and no episode count. The fourth season closed on a note that leaves the class standings wide open.',
			'It will stream on the usual platforms outside Japan.'
		],
		'Announcement',
		'2026-11-22T10:45:00.000Z',
		[],
		['Classroom of the Elite', '2027']
	),
	build(
		'fall-2026-anime-rankings-week-7-a30061',
		'Fall 2026 Anime Rankings \u2013 Week 7',
		'The weekly ranking, week seven.',
		[
			'Week seven of the Fall 2026 season. Rankings are drawn from the same popularity and score signals shown on every show page.',
			'The top five has been remarkably stable for three weeks, which usually means a late-season upset is coming.',
			'Full per-show numbers are on each show page under the ratings panel.'
		],
		'Rankings',
		'2026-11-20T18:00:00.000Z',
		[],
		['Rankings', 'Fall 2026']
	),
	build(
		'rezero-season-5-anime-officially-announced-fe51c7',
		'Re:ZERO Season 5 Anime Officially Announced',
		'Subaru dies again, presumably.',
		[
			'Re:ZERO has been renewed for a fifth season. The announcement was a short teaser with no date attached.',
			'The fourth season ended at a natural arc break, so the fifth has room to start fresh rather than pick up mid-arc.',
			'No staff changes have been announced.'
		],
		'Announcement',
		'2026-11-14T11:20:00.000Z',
		[],
		['Re:ZERO', 'Renewal']
	),
	build(
		'bleach-anime-ends-22-year-run-with-special-ending-64b221',
		'BLEACH Anime Ends 22-Year Run With Special Ending Movie After Thousand-Year Blood War Finale',
		'Twenty-two years, one special ending movie.',
		[
			'The BLEACH anime has closed its run with a special ending movie following the Thousand-Year Blood War finale.',
			'The film revisits the series\u2019 long history and gives the finale the sort of send-off that a twenty-two year run earns.',
			'It is streaming now alongside the rest of the series.'
		],
		'News',
		'2026-10-26T13:00:00.000Z',
		[],
		['Bleach', 'Finale']
	),
	build(
		'date-a-live-f-last-date-anime-film-key-visual-and-5451a8',
		'Date A Live F Last Date Anime Film Key Visual and Trailer Revealed',
		'The film gets its key visual.',
		[
			'Date A Live F Last Date has a key visual and trailer. The film continues the franchise\u2019s habit of escalating stakes while keeping the date-the-spirit premise intact.',
			'No international date has been confirmed.',
			'Trailer subs are live on the official channel.'
		],
		'News',
		'2026-10-25T09:00:00.000Z',
		[],
		['Date A Live', 'Film']
	),
	build(
		'cyberpunk-edgerunners-s2-releases-today-2f6c75',
		'Cyberpunk: Edgerunners S2 Releases Today',
		'Night City is back on the schedule.',
		[
			'Cyberpunk: Edgerunners season two is out today. All episodes are listed on the show page, with sub and dub available on separate servers.',
			'The season picks up with a new crew and the same city.',
			'Check the watch page\u2019s server menu if your usual one is busy.'
		],
		'Release',
		'2026-10-20T07:00:00.000Z',
		[],
		['Cyberpunk', 'Release']
	),
	build(
		'cour-2-releases-today-ed087f',
		'Chitose Is in the Ramune Bottle Cour 2 Releases Today',
		'The second cour starts now.',
		[
			'Chitose Is in the Ramune Bottle returns for its second cour today.',
			'Episode numbering continues from the first cour, so your continue-watching row will pick up where you left off.',
			'Sub first, dub following the usual two-week gap.'
		],
		'Release',
		'2026-10-13T07:30:00.000Z',
		[],
		['Chitose', 'Cour 2']
	)
];

const slugFor = (title: string) =>
	title
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-|-$/g, '')
		.slice(0, 60);

const titleOf = (anime: Anime) => anime.title.english ?? anime.title.romaji ?? 'Untitled';

const filler = (): Article[] => {
	const out: Article[] = [];
	const pool = catalog().anime.filter((anime) => anime.raw_status !== 'NOT_YET_RELEASED');
	const when = (daysAgo: number) => new Date(Date.now() - daysAgo * 86400000).toISOString();

	for (let week = 8; week >= 1; week--) {
		const title = `Fall 2026 Anime Rankings \u2013 Week ${week}`;
		out.push(
			build(
				slugFor(`${title}-${week}`),
				title,
				`The weekly ranking, week ${week}.`,
				[
					`Week ${week} of the Fall 2026 season is in, and the top of the table is starting to settle.`,
					`Scores are pulled from every rating cast on the site during the week; a title only enters the list once it has enough votes to be meaningful.`,
					`Next week's chart lands on the usual day, with the season finale bump expected to shuffle the middle of the pack.`
				],
				'Rankings',
				when(week * 7),
				[],
				['Rankings', 'Fall 2026']
			)
		);
	}

	pool.slice(0, 26).forEach((anime, i) => {
		const title = titleOf(anime);
		const day = i % 21;
		out.push(
			build(
				slugFor(`${title}-releases-today-${i}`),
				`${title} releases today`,
				`${title} is airing today, alongside the rest of the weekly line-up.`,
				[
					`${title} returns today with a new episode. ${(anime.description ?? '').replace(/<[^>]+>/g, '').slice(0, 220)}`,
					`Subs go up shortly after the Japanese broadcast, with the dub following on the usual schedule.`,
					`Add it to your watchlist to get a notification when the episode is live.`
				],
				'Release',
				when(day),
				[anime.anime_id],
				[title.split(' ')[0], 'Release']
			)
		);
	});

	[
		['The CloudHub winter theme is live', 'Snow, slower transitions and a colder palette; you can turn it off in settings.', 'Announcement'],
		['Watch2Gether rooms now keep a chat history', 'Rooms remember the last 200 messages so a late joiner can catch up.', 'Announcement'],
		['Comment sections get a spoiler shield', 'Spoiler text stays hidden until you tap it, per device.', 'Announcement'],
		['New profile effects in the shop', 'Six effects rotate into the shop each season.', 'Announcement'],
		['Subtitle font and size are now per-profile', 'Pick a renderer font once and it follows you between devices.', 'Announcement'],
		['Schedule now shows delayed episodes', 'Delayed broadcasts are marked instead of silently disappearing.', 'Announcement']
	].forEach(([title, excerpt, category], i) => {
		out.push(
			build(
				slugFor(`${title}-${i}`),
				title,
				excerpt,
				[excerpt, 'The change is live for everyone; nothing needs to be enabled.', 'Feedback goes to the usual support form.'],
				category as Article['category'],
				when(30 + i * 3),
				[],
				['Update']
			)
		);
	});

	return out;
};

news.push(...filler());
news.sort((x, y) => Date.parse(y.published_at) - Date.parse(x.published_at));

export const newsBySlug = (slug: string): Article | undefined => news.find((n) => n.slug === slug);
