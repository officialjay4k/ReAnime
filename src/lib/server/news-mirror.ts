/**
 * The news section as captured from the public site by `scripts/scrape-news.mjs`:
 * the listing cards, the category tab membership, and each article's head fields
 * and body markup. When the mirror is missing the RSS feed in `news-feed.ts`
 * still backs the pages.
 */
import { readFileSync } from 'node:fs';

export interface MirrorCard {
	href: string;
	title: string;
	image: string;
	srcset: string;
	sizes: string;
	featured: boolean;
	badge: string;
	byline: string;
	date: string;
	author: string;
	authorAvatar: string;
}

export interface MirrorArticle {
	category: string;
	categoryHref: string;
	datetime: string;
	date: string;
	read: string;
	featured: boolean;
	title: string;
	lead: string;
	author: string;
	handle: string;
	avatar: string;
	moderator: boolean;
	cover: string;
	coverSrcset?: string;
	coverSizes?: string;
	body: string;
	tags: string[];
	related: { href: string; cover: string; title: string }[];
}

interface Mirror {
	scraped_at: string;
	tabs: Record<string, string[]>;
	items: MirrorCard[];
	articles: Record<string, MirrorArticle>;
}

let mirror: Mirror | null | undefined;

export function newsMirror(): Mirror | null {
	if (mirror === undefined) {
		try {
			mirror = JSON.parse(readFileSync('data/news.json', 'utf8')) as Mirror;
		} catch {
			mirror = null;
		}
	}
	return mirror;
}

export const slugOf = (href: string) => href.replace(/^\/news\//, '');

/** Listing rows in the shape the news page renders. */
export function mirrorCards(): any[] {
	const m = newsMirror();
	if (!m) return [];
	return m.items.map((card) => ({
		slug: slugOf(card.href),
		title: card.title,
		hero: card.image,
		srcset: card.srcset,
		sizes: card.sizes,
		featured: card.featured,
		badge: card.badge,
		byline: card.byline,
		date_display: card.date,
		author: card.author,
		author_avatar: card.authorAvatar,
		source: 'Re:ANIME News',
		category: card.badge
	}));
}

/** Which tabs a card belongs to, keyed by the article slug. */
export function mirrorTabs(): Record<string, string[]> {
	const m = newsMirror();
	if (!m) return {};
	const out: Record<string, string[]> = {};
	for (const [tab, hrefs] of Object.entries(m.tabs)) out[tab] = hrefs.map(slugOf);
	return out;
}

export function mirrorArticle(slug: string): (MirrorArticle & { slug: string }) | null {
	const m = newsMirror();
	if (!m) return null;
	const hit = m.articles[`/news/${slug}`];
	return hit ? { ...hit, slug } : null;
}
