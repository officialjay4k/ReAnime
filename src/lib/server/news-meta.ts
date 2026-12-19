/**
 * Per-article presentation fields as the original news index renders them:
 * badge label, featured star, byline and the author chip. Extracted from the
 * rendered index; bodies and summaries stay ours.
 */
export interface NewsMeta {
	badge: string;
	featured: boolean;
	author: string;
	author_avatar: string;
	date_display: string;
	byline: string;
}

export const newsMeta: Record<string, NewsMeta> = {
	'the-apothecary-diaries-movie-final-trailer-9e9f7e': {
		badge: 'Announcement',
		featured: true,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Dec 7, 2026',
		byline: 'Written by Marko Jovanovic December 5, 2026'
	},
	'the-one-piece-remake-main-trailer-and-key-art-7f78a4': {
		badge: 'Announcement',
		featured: true,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Dec 2, 2026',
		byline: 'Written by Marko Jovanovic December 2, 2026'
	},
	'new-anime-releases-today-cf96a9': {
		badge: 'Seasonal',
		featured: true,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Nov 26, 2026',
		byline: "It's the most unique anime you'll see, ever!!"
	},
	'a-new-anime-hirayasumi-is-coming-next-year-9ded4d': {
		badge: 'Announcement',
		featured: true,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Sep 29, 2026',
		byline:
			"Guys it'll be the coziest Anime you'll start your year with!! Save this Anime in your Watch List!! 🔥"
	},
	'the-eminence-in-shadow-lost-echoes-reveals-main-a9ce5b': {
		badge: 'Announcement',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Nov 30, 2026',
		byline: 'Written by Marko Jovanovic. November 28, 2026'
	},
	'classroom-of-the-elite-season-5-announces-2027-162b04': {
		badge: 'Announcement',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Nov 22, 2026',
		byline: 'Written by Ken Pueyo'
	},
	'fall-2026-anime-rankings-week-7-a30061': {
		badge: 'Community',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Nov 20, 2026',
		byline: 'Written by Zeerak'
	},
	'rezero-season-5-anime-officially-announced-fe51c7': {
		badge: 'Announcement',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Nov 14, 2026',
		byline:
			'Re:ZERO -Starting Life in Another World- Season 5 has been officially announced. An ultra teaser visual was also released. Tappei Nagatsuki also released a comment, which you can read below'
	},
	'fall-2026-anime-rankings-week-6-63fa0c': {
		badge: 'Community',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Nov 13, 2026',
		byline: 'Written by Zeerak'
	},
	'fall-2026-anime-rankings-week-5-ec89da': {
		badge: 'Community',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Nov 6, 2026',
		byline: 'Written by Zeerak'
	},
	'fall-2026-anime-rankings-week-4-afbac7': {
		badge: 'Community',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Oct 30, 2026',
		byline:
			'The fourth weekly poll for the Fall 2026 anime season has concluded, and Bleach: Thousand-Year Blood War – The Calamity has taken first place for the second consecutive week with 25.31% of the votes, the highest share recorded so far this fall.'
	},
	'bleach-anime-ends-22-year-run-with-special-ending-64b221': {
		badge: 'Announcement',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Oct 26, 2026',
		byline:
			'BLEACH anime has officially ended after a near 22-year run following the release of BLEACH: Thousand-Year Blood War – The Calamity Episode 50. The final episode released on October 27, 2026, while the original BLEACH anime debuted in 2004.'
	},
	'date-a-live-f-last-date-anime-film-key-visual-and-5451a8': {
		badge: 'Announcement',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Oct 25, 2026',
		byline:
			'The project is described as a completely new anime continuing the main Date A Live story as Shido Itsuka and the Spirits enter the final stage of their battle. The teaser features the tagline: “Now, let us begin our final war, our final date.”'
	},
	'fall-2026-anime-rankings-week-2-7e39dc': {
		badge: 'Seasonal',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Oct 24, 2026',
		byline:
			'The second weekly poll for the Fall 2026 anime season has concluded, and Even the Student Council Has Its Holes! has taken first place for the second week in a row with 13.28% of the votes.'
	},
	'fall-2026-anime-rankings-week-1-5bbcca': {
		badge: 'Seasonal',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Oct 24, 2026',
		byline:
			'The first weekly poll for the Fall 2026 anime season has concluded, and Even the Student Council Has Its Holes! has taken the season’s first win with 11.85% of the votes.'
	},
	'fall-2026-anime-rankings-week-3-48993d': {
		badge: 'Seasonal',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Oct 24, 2026',
		byline:
			'The third weekly poll for the Fall 2026 anime season has concluded, and BLEACH: Thousand-Year Blood War – The Calamity has taken first place with 20.15% of the votes, ending Even the Student Council Has Its Holes!’s two-week winning streak. Source - Animecorner'
	},
	'cyberpunk-edgerunners-s2-releases-today-2f6c75': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 20, 2026',
		byline: 'Anime of the Year 2023 has returned to spread more trauma.. 🥀'
	},
	'cour-2-releases-today-ed087f': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 13, 2026',
		byline: 'After a year they are finally back 🥀'
	},
	's2-cour-2-releases-today-503f70': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 11, 2026',
		byline:
			'Taiyo and the Yozakura family face new dangerous missions and a mysterious conspiracy begins to unfold! 🥀'
	},
	'releases-today-9ff5f8': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 11, 2026',
		byline: "After a long 8 yrs, it's finally bacckk!! 😭"
	},
	'new-anime-releases-today-42a48c': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 9, 2026',
		byline:
			'A dark romantic thriller blending a dangerous assassin, a desperate marriage proposal, and a twisted love story ✌️'
	},
	'new-anime-releases-today-d76e59': {
		badge: 'Announcement',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 7, 2026',
		byline:
			'A highly anticipated reboot of the classic CLAMP series, featuring stunning visuals and modern animation!'
	},
	's2-releases-today-7cdbc2': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 7, 2026',
		byline: 'Siesta san is finally returning after a long 5 yrs gng 😭'
	},
	'season-2-releases-today-effd90': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 4, 2026',
		byline: 'Ashito Kun is finally back after a long 4 years 🙌'
	},
	'season-2-releases-today-88267f': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 4, 2026',
		byline: 'Ending the last season on a cliffhanger, it finally is here 🥀'
	},
	'season-2-releases-today-b8a2c7': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 3, 2026',
		byline:
			"It's finally back after 5 yrs of wait, the home strech for Asta becoming the Wizard King 🥀"
	},
	'season-2-releases-today-09277b': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 2, 2026',
		byline: "After quite some time, Shiki Ichinose is back, here's everything you need to know."
	},
	'season-4-titled-war-of-the-three-titans-arc-87674e': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 2, 2026',
		byline: "After a long 3 yrs, we're getting to watch something PEAK again 🙌"
	},
	'the-apothecary-dairies-s3-is-releasing-today-b2db90': {
		badge: 'Seasonal',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Oct 2, 2026',
		byline:
			"Finally after a year, we're getting a sequel and here's everything you should know about it!!"
	},
	'ranma-season-3-is-releasing-in-3-days-0d6b99': {
		badge: 'Announcement',
		featured: false,
		author: '𝖸υʝꪱᜒ',
		author_avatar: '/authors/author-833e29c3.png',
		date_display: 'Sep 30, 2026',
		byline:
			'Ranma ½ Anime is consistently releasing New season each year from 2024 &amp; Season 3 has released a New Trailer! 🥀'
	},
	'fall-2026-anime-lineup-39f589': {
		badge: 'Seasonal',
		featured: false,
		author: 'Tokisakiss',
		author_avatar: '/authors/author-e9df58fc.png',
		date_display: 'Sep 29, 2026',
		byline: 'We ALL are excited for this!!!'
	}
};
