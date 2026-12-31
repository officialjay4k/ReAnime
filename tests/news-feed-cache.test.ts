import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

/**
 * The feed is served from three places, in order: the isolate cache, the edge
 * cache, then the publishers. These cover the two that decide page latency: an
 * edge copy must answer without touching the network, and a cold isolate with
 * nothing anywhere must not hold the page for the length of a feed timeout.
 */

const RSS = `<?xml version="1.0"?><rss><channel>
<item><title>First story</title><link>https://example.test/one</link>
<description>Body of the first story.</description>
<pubDate>Wed, 02 Dec 2026 10:00:00 +0000</pubDate></item>
</channel></rss>`;

const article = (title: string) => ({
	slug: title.toLowerCase().replace(/\s+/g, '-'),
	title,
	desc: '',
	image: 'https://example.test/img.jpg',
	source: 'Anime Corner',
	link: 'https://example.test/x',
	published_at: '2026-12-02T10:00:00.000Z',
	excerpt: '',
	body: [''],
	category: 'News' as const,
	author: '',
	read_minutes: 1,
	tags: []
});

let putCount = 0;

const stubEdge = (items: unknown[] | null) => {
	putCount = 0;
	(globalThis as { caches?: unknown }).caches = {
		default: {
			match: async () => (items ? new Response(JSON.stringify(items)) : undefined),
			put: async () => {
				putCount++;
			}
		}
	};
};

const loadFresh = async () => {
	vi.resetModules();
	return (await import('$lib/server/news-feed')) as typeof import('$lib/server/news-feed');
};

describe('news feed caching', () => {
	beforeEach(() => {
		vi.resetModules();
		// A fresh store per test: the feed now reads the shared document, so a row left
		// behind by a local run would answer these tests instead of the stubbed feeds.
		process.env.REANIME_DATA_DIR = mkdtempSync(join(tmpdir(), 'reanime-news-'));
	});

	afterEach(() => {
		delete (globalThis as { caches?: unknown }).caches;
		vi.unstubAllGlobals();
	});

	it('answers from the edge copy without waiting on the publishers', async () => {
		// The refresh behind the response is expected; the response must not await it.
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise(() => {}))
		);
		stubEdge([article('Cached story')]);

		const { feedArticles } = await loadFresh();
		const started = Date.now();
		const items = await feedArticles();
		const elapsed = Date.now() - started;

		expect(items.map((a) => a.title)).toEqual(['Cached story']);
		// The publisher stub never resolves, so any wait on it costs seconds;
		// 1s still proves 'no network wait' without flaking under suite load.
		expect(elapsed).toBeLessThan(1000);
	});

	it('reads the shared document instead of the publishers', async () => {
		// The production symptom: every request was cold, so every request raced the
		// feeds, lost, and answered an empty list. The document is shared, so it has
		// to answer before any network call is attempted.
		vi.stubGlobal(
			'fetch',
			vi.fn(() => new Promise(() => {}))
		);
		stubEdge(null);

		// Same module registry as the feed: loadFresh resets modules, so the store has
		// to be imported after it or the row lands on a discarded copy.
		const { feedArticles } = await loadFresh();
		const dbMod = await import('$lib/server/db');
		const store = dbMod.db();
		store.news_cache = [{ id: 'feed', at: Date.now(), items: [article('Stored story')] }];
		try {
			const started = Date.now();
			const items = await feedArticles();
			expect(items.map((a) => a.title)).toEqual(['Stored story']);
			// Same reasoning: the stubbed publishers hang, so <1s proves no wait.
			expect(Date.now() - started).toBeLessThan(1000);
		} finally {
			store.news_cache = [];
			dbMod.save();
		}
	});

	it('does not hold a cold request for the feed timeout', async () => {
		vi.stubGlobal(
			'fetch',
			vi.fn(
				() =>
					new Promise((resolve) => {
						// Slower than any page should wait; the request must give up first.
						setTimeout(() => resolve(new Response(RSS)), 12_000);
					})
			)
		);
		stubEdge(null);

		const { feedArticles } = await loadFresh();
		const started = Date.now();
		const items = await feedArticles();
		const elapsed = Date.now() - started;

		expect(items).toEqual([]);
		// Gives up at the 5 s cold window, well before the 12 s feed.
		expect(elapsed).toBeLessThan(6000);
	}, 15_000);

	it('parses the feeds, caches the list, and writes it to the edge', async () => {
		vi.stubGlobal('fetch', vi.fn(async () => new Response(RSS)));
		stubEdge(null);

		const { feedArticles } = await loadFresh();
		const items = await feedArticles();

		expect(items.length).toBeGreaterThan(0);
		expect(items[0].title).toBe('First story');
		// The parsed list is put in the edge cache before the images are fetched, so
		// the next isolate never waits on publisher pages.
		await vi.waitFor(() => expect(putCount).toBeGreaterThan(0));

		const again = await feedArticles();
		expect(again[0].title).toBe('First story');
	});
});
