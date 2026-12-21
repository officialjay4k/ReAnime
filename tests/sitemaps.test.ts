import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';
import { robots, sitemapRoute } from '../src/lib/server/sitemaps';

/**
 * The sitemaps mirror the reference: an index, a pages file that carries the six
 * static routes plus the news articles, and community shards that answer 404 for
 * a number past the last one instead of an empty document.
 */

const ORIGIN = 'https://sitemap.test';

const body = async (path: string) => {
	const response = await sitemapRoute(path, ORIGIN);
	expect(response).toBeTruthy();
	expect(response!.headers.get('content-type')).toContain('application/xml');
	return response!.text();
};

describe('sitemaps', () => {
	it('lists the pages file and the community shards in the index', async () => {
		const xml = await body('/sitemap.xml');
		expect(xml).toContain('<sitemapindex');
		expect(xml).toContain(`${ORIGIN}/sitemap-pages.xml`);
		expect(xml).toContain(`${ORIGIN}/sitemap-community-1.xml`);
	});

	// The pages file also lists the news articles, so on a cold cache this one
	// waits on the feed fetch the way a first request in production does.
	it('carries the six static routes in the pages file', { timeout: 30000 }, async () => {
		const xml = await body('/sitemap-pages.xml');
		for (const path of ['/', '/home', '/search', '/community', '/news', '/watch2gether']) {
			expect(xml).toContain(`<loc>${ORIGIN}${path}</loc>`);
		}
		expect(xml).toContain('<priority>1.0</priority>');
	});

	it('lists a thread in the first shard with its lastmod', async () => {
		const anna = await signup();
		const created = await call(anna.token, '/community/posts', {
			method: 'POST',
			body: {
				title: 'Sitemap shard probe',
				content: 'A thread that has to be discoverable.',
				category: 'general'
			}
		});
		expect(created.status).toBe(200);
		const slug = created.body.post.slug as string;

		const xml = await body('/sitemap-community-1.xml');
		expect(xml).toContain(`<loc>${ORIGIN}/community/${slug}</loc>`);
		expect(xml).toContain('<changefreq>weekly</changefreq>');
		expect(xml).toMatch(/<lastmod>\d{4}-\d{2}-\d{2}<\/lastmod>/);
	});

	it('answers nothing past the last shard, so the path 404s', async () => {
		expect(await sitemapRoute('/sitemap-community-99.xml', ORIGIN)).toBeNull();
		expect(await sitemapRoute('/sitemap-community-0.xml', ORIGIN)).toBeNull();
		expect(await sitemapRoute('/sitemap-community-one.xml', ORIGIN)).toBeNull();
	});

	it('leaves every other path to the router', async () => {
		expect(await sitemapRoute('/community/some-thread', ORIGIN)).toBeNull();
		expect(await sitemapRoute('/sitemap-pages.xml.bak', ORIGIN)).toBeNull();
	});

	it('names the sitemap on the origin the request arrived on', () => {
		const text = robots(ORIGIN);
		expect(text).toContain('User-agent: *');
		expect(text).toContain('Disallow:\n');
		expect(text).toContain(`Sitemap: ${ORIGIN}/sitemap.xml`);
	});
});
