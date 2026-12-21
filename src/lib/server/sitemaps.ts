/**
 * Sitemaps, shaped like the ones reanime.cz serves: an index, one pages file
 * carrying the six static routes plus every news article, and community shards
 * of ten thousand threads each. The catalogue itself is not listed there and is
 * not listed here either.
 *
 * Handled from `hooks.server.ts` rather than a route directory because the shard
 * URLs are `/sitemap-community-1.xml`, and a SvelteKit parameter has to own a
 * whole path segment.
 */
import { db } from '$lib/server/db';
import { feedArticles } from '$lib/server/news-feed';

const SHARD_SIZE = 10_000;

/** The same six routes the reference lists, with the same hints and priorities. */
const STATIC_ROUTES: Array<[path: string, priority: string, changefreq: string]> = [
	['/', '1.0', 'hourly'],
	['/home', '0.9', 'hourly'],
	['/search', '0.8', 'weekly'],
	['/community', '0.8', 'hourly'],
	['/news', '0.7', 'daily'],
	['/watch2gether', '0.7', 'weekly']
];

const escapeXml = (value: string) =>
	value
		.replace(/&/g, '&amp;')
		.replace(/</g, '&lt;')
		.replace(/>/g, '&gt;')
		.replace(/"/g, '&quot;')
		.replace(/'/g, '&apos;');

const day = (value: string | undefined | null): string | undefined => {
	if (!value) return undefined;
	const parsed = new Date(value);
	if (Number.isNaN(parsed.getTime())) return undefined;
	return parsed.toISOString().slice(0, 10);
};

const urlEntry = (
	loc: string,
	hints: { lastmod?: string; changefreq?: string; priority?: string }
): string => {
	const parts = [`\t<loc>${escapeXml(loc)}</loc>`];
	if (hints.lastmod) parts.push(`\t<lastmod>${hints.lastmod}</lastmod>`);
	if (hints.changefreq) parts.push(`\t<changefreq>${hints.changefreq}</changefreq>`);
	if (hints.priority) parts.push(`\t<priority>${hints.priority}</priority>`);
	return `\t<url>\n${parts.map((part) => '\t' + part).join('\n')}\n\t</url>`;
};

const urlset = (entries: string[]): Response =>
	new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`,
		{ headers: XML_HEADERS }
	);

const XML_HEADERS = {
	'content-type': 'application/xml; charset=utf-8',
	'cache-control': 'public, max-age=1800, s-maxage=3600'
};

const communityShards = (total: number): number => Math.max(1, Math.ceil(total / SHARD_SIZE));

const index = (origin: string, posts: number): Response => {
	const shards = [
		`\t<sitemap>\n\t\t<loc>${escapeXml(origin + '/sitemap-pages.xml')}</loc>\n\t</sitemap>`
	];
	for (let n = 1; n <= communityShards(posts); n += 1) {
		shards.push(
			`\t<sitemap>\n\t\t<loc>${escapeXml(`${origin}/sitemap-community-${n}.xml`)}</loc>\n\t</sitemap>`
		);
	}
	return new Response(
		`<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${shards.join('\n')}\n</sitemapindex>\n`,
		{ headers: XML_HEADERS }
	);
};

const pages = async (origin: string): Promise<Response> => {
	const entries = STATIC_ROUTES.map(([path, priority, changefreq]) =>
		urlEntry(origin + path, { changefreq, priority })
	);
	for (const article of await feedArticles()) {
		entries.push(
			urlEntry(`${origin}/news/${article.slug}`, {
				lastmod: day(article.published_at),
				changefreq: 'monthly',
				priority: '0.6'
			})
		);
	}
	return urlset(entries);
};

const communityShard = (origin: string, shard: number): Response | null => {
	const posts = [...db().posts].sort(
		(a, b) => +new Date(b.created_at) - +new Date(a.created_at)
	);
	if (shard < 1 || shard > communityShards(posts.length)) return null;
	const slice = posts.slice((shard - 1) * SHARD_SIZE, shard * SHARD_SIZE);
	return urlset(
		slice.map((post) =>
			urlEntry(`${origin}/community/${post.slug}`, {
				lastmod: day(post.edited_at ?? post.created_at),
				changefreq: 'weekly',
				priority: '0.6'
			})
		)
	);
};

/**
 * Answers a sitemap URL, or null when the path is something else. A shard number
 * past the last shard is null too, so it falls through to the ordinary 404.
 */
export async function sitemapRoute(pathname: string, origin: string): Promise<Response | null> {
	if (pathname === '/sitemap.xml') return index(origin, db().posts.length);
	if (pathname === '/sitemap-pages.xml') return pages(origin);
	const shard = /^\/sitemap-community-(\d+)\.xml$/.exec(pathname);
	if (shard) return communityShard(origin, Number(shard[1]));
	return null;
}

/** robots.txt names the origin the request arrived on, so a preview allows its own sitemap. */
export const robots = (origin: string): string =>
	[
		'# allow crawling everything by default',
		'User-agent: *',
		'Disallow:',
		'',
		`Sitemap: ${origin}/sitemap.xml`,
		''
	].join('\n');
