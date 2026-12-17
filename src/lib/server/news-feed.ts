/**
 * News is sourced from public anime newsroom RSS feeds. Nothing is authored
 * locally: if every feed is unreachable the pages show an empty state instead
 * of placeholder articles.
 */

export interface FeedArticle {
	slug: string;
	title: string;
	desc: string;
	image: string;
	source: string;
	link: string;
	published_at: string;
	excerpt: string;
	body: string[];
	category: 'News' | 'Rankings' | 'Release' | 'Announcement';
	author: string;
	read_minutes: number;
	tags: string[];
}

const FEEDS = [
	{ url: 'https://www.animecorner.me/feed/', name: 'Anime Corner' },
	{ url: 'https://animehunch.com/feed/', name: 'Anime Hunch' },
	{ url: 'https://animeshelter.com/feed/', name: 'Anime Shelter' }
];

const TTL_MS = 15 * 60 * 1000;
const EMPTY_TTL_MS = 30 * 1000;

let cache: { at: number; items: FeedArticle[] } = { at: 0, items: [] };
let inflight: Promise<FeedArticle[]> | null = null;

const decode = (s: string) =>
	s
		.replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, '$1')
		.replace(/&lt;/g, '<')
		.replace(/&gt;/g, '>')
		.replace(/&quot;/g, '"')
		.replace(/&#0?39;/g, "'")
		.replace(/&apos;/g, "'")
		.replace(/&nbsp;/g, ' ')
		.replace(/&#8217;/g, '\u2019')
		.replace(/&#8216;/g, '\u2018')
		.replace(/&#8220;/g, '\u201c')
		.replace(/&#8221;/g, '\u201d')
		.replace(/&#8211;/g, '\u2013')
		.replace(/&#8212;/g, '\u2014')
		.replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)))
		.replace(/&amp;/g, '&');

const stripTags = (html: string) =>
	decode(
		html
			.replace(/<(script|style)[\s\S]*?<\/\1>/gi, '')
			.replace(/<br\s*\/?>/gi, '\n')
			.replace(/<\/(p|div|li|h\d)>/gi, '\n')
			.replace(/<[^>]+>/g, '')
	)
		.replace(/[ \t]+/g, ' ')
		.replace(/\n{3,}/g, '\n\n')
		.trim();

const pick = (xml: string, tag: string): string => {
	const m = xml.match(new RegExp(`<${tag}[^>]*>([\\s\\S]*?)</${tag}>`, 'i'));
	return m ? decode(m[1]).trim() : '';
};

const pickAttr = (xml: string, tag: string, attr: string): string => {
	const m = xml.match(new RegExp(`<${tag}[^>]*\\s${attr}=["']([^"']+)["']`, 'i'));
	return m ? decode(m[1]).trim() : '';
};

const slugify = (s: string) =>
	s
		.toLowerCase()
		.replace(/[^a-z0-9]+/g, '-')
		.replace(/^-+|-+$/g, '')
		.slice(0, 90);

const categorize = (title: string, body: string): FeedArticle['category'] => {
	const t = `${title} ${body}`.toLowerCase();
	if (/\b(ranking|top \d+|poll|best of)\b/.test(t)) return 'Rankings';
	if (/\b(premiere|release date|streaming|season|trailer|debut)\b/.test(t)) return 'Release';
	if (/\b(announce|delay|postpone|cancel|apolog)\b/.test(t)) return 'Announcement';
	return 'News';
};

const parseRss = (xml: string, source: string): FeedArticle[] => {
	const chunks = xml.split(/<item[\s>]/i).slice(1);
	const out: FeedArticle[] = [];
	for (const chunk of chunks) {
		const item = chunk.slice(0, chunk.search(/<\/item>/i) + 1);
		const title = stripTags(pick(item, 'title'));
		if (!title) continue;
		const link = pick(item, 'link') || pickAttr(item, 'link', 'href');
		const rawBody =
			pick(item, 'content:encoded') || pick(item, 'description') || pick(item, 'summary');
		const text = stripTags(rawBody);
		const paragraphs = text.split(/\n{1,}/).map((p) => p.trim()).filter((p) => p.length > 0);
		const image =
			pickAttr(item, 'media:content', 'url') ||
			pickAttr(item, 'media:thumbnail', 'url') ||
			pickAttr(item, 'enclosure', 'url') ||
			(rawBody.match(/<img[^>]+(?:data-src|data-lazy-src|srcset|src)=["']([^"'\s]+)/i)?.[1] ?? '');
		const published = pick(item, 'pubDate') || pick(item, 'published') || pick(item, 'updated');
		const when = published ? new Date(published) : new Date();
		const excerpt = (paragraphs[0] ?? '').slice(0, 240);
		out.push({
			slug: slugify(`${title}-${source.split(' ')[0]}`),
			title,
			desc: excerpt,
			image,
			source,
			link,
			published_at: Number.isNaN(when.getTime()) ? new Date().toISOString() : when.toISOString(),
			excerpt,
			body: paragraphs.length ? paragraphs : [excerpt],
			category: categorize(title, text),
			author: source,
			read_minutes: Math.max(1, Math.round(text.split(/\s+/).length / 220)),
			tags: []
		});
	}
	return out;
};

/** Feeds often omit artwork; the article page carries it in og:image. */
const ogImage = async (url: string): Promise<string> => {
	try {
		const res = await fetch(url, {
			headers: { 'user-agent': 'Mozilla/5.0 (compatible; ReAnimeClone/1.0)' },
			signal: AbortSignal.timeout(6000)
		});
		if (!res.ok) return '';
		const html = (await res.text()).slice(0, 200000);
		const m =
			html.match(/<meta[^>]+property=["']og:image["'][^>]+content=["']([^"']+)["']/i) ??
			html.match(/<meta[^>]+content=["']([^"']+)["'][^>]+property=["']og:image["']/i) ??
			html.match(/<meta[^>]+name=["']twitter:image["'][^>]+content=["']([^"']+)["']/i);
		return m ? decode(m[1]) : '';
	} catch {
		return '';
	}
};

const enrich = async (items: FeedArticle[]): Promise<FeedArticle[]> => {
	const missing = items.filter((a) => !a.image).slice(0, 16);
	await Promise.all(
		missing.map(async (a) => {
			a.image = await ogImage(a.link);
		})
	);
	return items;
};

const load = async (): Promise<FeedArticle[]> => {
	const results = await Promise.all(
		FEEDS.map(async (feed) => {
			try {
				const res = await fetch(feed.url, {
					headers: { 'user-agent': 'Mozilla/5.0 (compatible; ReAnimeClone/1.0)' },
					signal: AbortSignal.timeout(8000)
				});
				if (!res.ok) return [];
				return parseRss(await res.text(), feed.name);
			} catch {
				return [];
			}
		})
	);
	const seen = new Set<string>();
	const list = results
		.flat()
		.filter((a) => (seen.has(a.slug) ? false : (seen.add(a.slug), true)))
		.sort((a, b) => Date.parse(b.published_at) - Date.parse(a.published_at))
		.slice(0, 60);
	return enrich(list);
};

export const feedArticles = async (): Promise<FeedArticle[]> => {
        const age = Date.now() - cache.at;
        const refresh = () => {
                if (inflight) return inflight;
                inflight = load()
                        .then((items) => {
                                cache = { at: Date.now(), items: items.length ? items : cache.items };
                                return cache.items;
                        })
                        .catch(() => {
                                cache = { at: Date.now(), items: cache.items };
                                return cache.items;
                        })
                        .finally(() => {
                                inflight = null;
                        });
                return inflight;
        };
        if (cache.items.length) {
                // Serve what we have and refresh behind the request once it ages out,
                // so a slow feed never shows up as a slow page.
                if (age > TTL_MS) void refresh();
                return cache.items;
        }
        if (age < EMPTY_TTL_MS) return [];
        return refresh();
};

export const feedArticle = async (slug: string): Promise<FeedArticle | undefined> =>
	(await feedArticles()).find((a) => a.slug === slug);
