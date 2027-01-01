import { expect, test, type Page } from '@playwright/test';

/**
 * Layout and render checks for the five entry points, at the three widths the
 * site designs for.
 *
 * Deliberately not here: playback. Stream resolution depends on upstream
 * providers and is flaky by nature, so the watch page is asserted on structure
 * (episode list, counters, dub badge) and pixels only.
 */

type Route = {
	name: string;
	path: string;
	/** Null where the route ships no title yet (signed-out preferences sets none). */
	title: RegExp | null;
	heading?: RegExp;
	/** App chrome (header + home link) is expected on every page but the landing splash. */
	chrome: boolean;
	/** Content assertions that make the screenshot meaningful. */
	expectContent: (page: Page) => Promise<void>;
	/** Regions whose pixels depend on a third party rather than our layout. */
	mask?: (page: Page) => ReturnType<Page['locator']>[];
	/**
	 * Capture only the top of the page. Below this line the watch route holds a
	 * related-seasons strip and a comment thread whose rows arrive over the network, so
	 * their boxes move between two loads of the same build.
	 */
	clipHeight?: number;
};

const ROUTES: Route[] = [
	{
		name: 'landing',
		path: '/',
		title: /anime/i,
		heading: /watch free anime online/i,
		chrome: false,
		expectContent: async (page) => {
			await expect(
				page.getByRole('link', { name: /watch now|explore the catalog|schedule/i }).first()
			).toBeVisible();
		}
	},
	{
		name: 'home',
		path: '/home',
		title: /anime/i,
		heading: /latest anime/i,
		chrome: true,
		expectContent: async (page) => {
			expect(await page.locator('main img').count(), 'cover art rendered').toBeGreaterThan(10);
		}
	},
	{
		name: 'watch',
		path: '/watch/one-piece-xamk74',
		title: /watch one piece/i,
		heading: /watch one piece episode 1/i,
		chrome: true,
		// Playback comes from an upstream resolver: the same build paints a poster,
		// an error card or a spinner depending on that service, and none of those is
		// a layout regression. Chrome and the episode list stay compared.
		mask: (page) => [page.locator('#player-wrapper')],
		clipHeight: 620,
		expectContent: async (page) => {
			// The list is the page — 100 rows per page of the 1180 — plus the dub
			// track control. Counters come from the API because they are data, and
			// the badge is checked by text so a layout change cannot hide it.
			const rows = await page.locator('a[href*="/watch/one-piece-xamk74?ep="]').count();
			expect(rows, 'episode links').toBeGreaterThanOrEqual(100);
			// On phones the track switcher lives inside the collapsed menu, so the
			// control only has to exist in the document.
			expect(await page.getByText(/DUB/).count(), 'dub availability in the document').toBeGreaterThan(0);

			const payload = await page.request.get('/api/v1/watch/one-piece-xamk74');
			expect(payload.status(), 'watch payload status').toBe(200);
			const data = await payload.json();
			expect(data.anime.dubbed, 'dub episodes reported').toBe(1164);
			expect(data.episodes.filter((episode: { dub?: boolean }) => episode.dub).length).toBe(1164);
		}
	},
	{
		name: 'leaderboard',
		path: '/leaderboard',
		title: /leaderboard/i,
		heading: /global ranking|hall of fame/i,
		chrome: true,
		expectContent: async (page) => {
			// The v1 boards render no rows against the empty test store, so the board
			// itself (tabs + empty state) is what has to be there.
			await expect(page.locator('main')).toContainText(/most completed|most shards|no players|hall of fame/i);
		}
	},
	{
		name: 'settings',
		// There is no `/settings` route; preferences live under the profile.
		// Signed out the page renders the app chrome plus its sign-in prompt.
		path: '/profile/preferences',
		title: null,
		chrome: true,
		expectContent: async (page) => {
			await expect(page.locator('main')).toContainText(
				/preferences|appearance|theme|sign in|log in/i
			);
		}
	},
	{
		name: 'search',
		path: '/search?q=one',
		title: /anime/i,
		chrome: true,
		expectContent: async (page) => {
			expect(await page.locator('main img').count(), 'result covers').toBeGreaterThan(3);
		}
	},
	{
		name: 'anime-detail',
		path: '/anime/one-piece-xamk74',
		title: /one piece/i,
		chrome: true,
		expectContent: async (page) => {
			await expect(page.locator('main')).toContainText(/episode|synopsis|overview|watch/i);
		}
	},
	{
		name: 'schedule',
		path: '/schedule',
		title: /schedule|anime/i,
		chrome: true,
		expectContent: async (page) => {
			await expect(page.locator('main')).toContainText(/monday|tuesday|wednesday|today|airing/i);
		}
	},
	{
		name: 'news',
		path: '/news',
		title: /news|anime/i,
		chrome: true,
		expectContent: async (page) => {
			await expect(page.locator('main')).toContainText(/news|article|read/i);
		}
	},
	{
		name: 'community',
		path: '/community',
		title: /community|anime/i,
		chrome: true,
		expectContent: async (page) => {
			await expect(page.locator('main')).toContainText(/post|discussion|topic|community/i);
		}
	}
];

/** Uncaught exceptions we tolerate: they come from endpoints that answer 401 when signed out. */
const IGNORED_PAGE_ERRORS = [/Failed to fetch/i, /NetworkError/i];

const isChallenge = (title: string) =>
	/just a moment|attention required|checking your browser|cloudflare/i.test(title);

/**
 * Bring the page to a stable frame. The screenshots are viewport-only, so only
 * what is on screen has to settle: webfonts loaded and the visible images
 * decoded. No scrolling — feeds append as they move, and lazy images below the
 * fold never fire, both of which hang a "wait for everything" helper.
 */
async function settle(page: Page) {
	await page.evaluate(() => document.fonts.ready.then(() => undefined));
	await page.waitForLoadState('networkidle', { timeout: 5000 }).catch(() => {
		/* pages that poll never idle; the checks below still settle the frame */
	});
	await Promise.race([
		page.evaluate(async () => {
			const inView = (img: Element) => {
				const box = img.getBoundingClientRect();
				return (
					box.bottom > 0 &&
					box.top < window.innerHeight &&
					box.right > 0 &&
					box.left < window.innerWidth
				);
			};
			// `complete` only means the bytes arrived; `decode()` waits for the
			// bitmap, which is what the screenshot actually paints. Background
			// images (the hero) are fetched separately and settle with the frame.
			await Promise.all(
				[...document.images].filter(inView).map((img) => img.decode().catch(() => undefined))
			);
			// Card covers are CSS background images, which `document.images` never sees:
			// the news grid painted black boxes while every <img> had already decoded.
			// Preload each URL so the frame paints the same bytes on every run.
			const backgrounds = new Set<string>();
			for (const element of document.querySelectorAll('*')) {
				const style = getComputedStyle(element).backgroundImage;
				if (!style || style === 'none') continue;
				for (const match of style.matchAll(/url\("?([^")]+)"?\)/g)) backgrounds.add(match[1]);
			}
			await Promise.all(
				[...backgrounds].slice(0, 60).map(
					(url) =>
						new Promise<void>((resolve) => {
							const probe = new Image();
							probe.onload = () => resolve();
							probe.onerror = () => resolve();
							probe.src = url;
						})
				)
			);
			await document.fonts.ready;
		}),
		page.waitForTimeout(6000)
	]);
	// Lists that arrive after hydration change the page height as they fill in, and one
	// captured frame then holds a section the next run does not. Waiting for the height and
	// image count to hold still keeps the frame on the finished page.
	await page
		.waitForFunction(
			() => {
				const w = window as unknown as { __frame?: { h: number; n: number; steady: number } };
				const h = Math.round(document.body.getBoundingClientRect().height);
				const n = document.images.length;
				const prev = w.__frame;
				w.__frame = { h, n, steady: prev && prev.h === h && prev.n === n ? prev.steady + 1 : 0 };
				return w.__frame.steady >= 4;
			},
			null,
			{ timeout: 8000, polling: 100 }
		)
		.catch(() => {
			/* a page that polls forever still gets the frame below */
		});
	await page.waitForTimeout(300);
	// Update mode writes the first frame it paints, while a comparison run waits for two
	// identical ones. Without a throwaway capture the baseline was written mid-paint and no
	// later run could match it, which read as a regression on whichever frame was unlucky.
	await page.screenshot({ animations: 'disabled' }).catch(() => undefined);
}

// The hero rotates every 6s and relative times re-render on a timer, so a real
// clock makes every run a slightly different picture. Freezing time before load
// pins the first slide and keeps the frame comparable; Playwright still drives
// its own timeouts, only the page's timers stop advancing.
test.beforeEach(async ({ page }) => {
	await page.clock.install({ time: new Date('2026-06-01T12:00:00Z') });
	// The seasonal hint sheet opens 2.5s after hydration, so whether it lands inside the
	// settle window depends on how fast the page hydrates. Declaring it already dismissed
	// keeps the frame about layout instead of about hydration speed.
	await page.addInitScript(() => {
		try {
			localStorage.setItem('project_r_xmas_hint', '1');
			localStorage.setItem('project_r_xmas_theme', '0');
		} catch {
			/* storage blocked: the sheet then cannot fire on its own */
		}
	});
});

for (const route of ROUTES) {
	test.describe(route.name, () => {
		test(`${route.path} renders and matches its baseline`, async ({ page }) => {
			const pageErrors: string[] = [];
			page.on('pageerror', (error) => pageErrors.push(error.message));

			// A deploy rolling through the Worker answers 5xx for a moment; that is
			// not a layout regression, so one quiet retry is allowed.
			let response = await page.goto(route.path, { waitUntil: 'domcontentloaded' });
			if (response && response.status() >= 500) {
				await page.waitForTimeout(3000);
				response = await page.reload({ waitUntil: 'domcontentloaded' });
			}
			expect(response, 'navigation response').not.toBeNull();
			expect(response!.status(), `${route.path} status`).toBeLessThan(400);

			const title = await page.title();
			expect(isChallenge(title), `bot challenge instead of the page: ${title}`).toBe(false);
			if (route.title) expect(title).toMatch(route.title);

			if (route.heading) {
				await expect(page.locator('h1').first()).toHaveText(route.heading);
			}
			await expect(page.locator('main').first()).toBeVisible();

			if (route.chrome) {
				await expect(page.locator('header').first()).toBeVisible();
				await expect(page.getByRole('link', { name: /home/i }).first()).toBeVisible();
			}

			await expect(async () => {
				const text = await page.locator('body').innerText();
				expect(text.length, 'page has content').toBeGreaterThan(200);
			}).toPass();

			await settle(page);
			await route.expectContent(page);

			// The global chat dock and the radio mini-player are live widgets: they
			// connect, resize and animate on their own schedule, so they are hidden
			// before the layout is measured and shot. They are already masked for the
			// pixels; hiding them also keeps their resize out of the overflow metric.
			await page.addStyleTag({
				content: '.gc-root,[class*="rd-mini"]{display:none !important}'
			});
			await page.waitForTimeout(150);

			// A centred layout that overflows the viewport is the responsive
			// failure this suite exists to catch.
			const overflow = await page.evaluate(
				() => document.documentElement.scrollWidth - document.documentElement.clientWidth
			);
			expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(1);

			// The canary points VISUAL_BASE_URL at the deployment, where the rows are
			// whatever members actually posted; the branch job builds against a throwaway
			// store and holds these frames to the pixel. The canary still fails on a page
			// that will not load, a console error, sideways scroll or a redrawn layout.
			const liveSite = !/^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(
				process.env.VISUAL_BASE_URL ?? ''
			);
			const viewport = page.viewportSize();
			await expect(page).toHaveScreenshot(`${route.name}.png`, {
				fullPage: false,
				...(route.clipHeight && viewport
					? {
							clip: {
								x: 0,
								y: 0,
								width: viewport.width,
								height: Math.min(viewport.height, route.clipHeight)
							}
						}
					: {}),
				// A live glyph inside a countdown or a "N watching" line can differ by a couple of
				// hundred pixels between two loads; a moved box or a restyled block is orders of
				// magnitude larger, so a fifth of a percent still fails those.
				maxDiffPixelRatio: liveSite ? 0.45 : 0.002,
				mask: [
					page.locator('time'),
					page.locator('[aria-live]'),
					page.locator('[data-visual-volatile]'),
					// The chat dock's preview line and "N here" counter move with
					// whoever is connected, and covers arrive from a third-party
					// feed: neither says anything about layout.
					page.locator('.gc-root'),
					page.locator('img[src^="http"]'),
					// Covers are third-party art: a bright one lands on the blurred
					// placeholder for a frame or two while it decodes, so the tile's pixels
					// depend on network timing while its box does not. The boxes stay compared.
					page.locator('img[src*="/cover/"], img[src*="/banner/"]'),
					...(route.mask?.(page) ?? [])
				]
			});

			const unexpected = pageErrors.filter(
				(message) => !IGNORED_PAGE_ERRORS.some((re) => re.test(message))
			);
			expect(unexpected, 'uncaught page errors').toEqual([]);
		});
	});
}
