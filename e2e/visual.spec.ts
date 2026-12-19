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
                expectContent: async (page) => {
                        // The list is the page — 100 rows per page of the 1180 — plus the dub
                        // track control. Counters come from the API because they are data, and
                        // the badge is checked by text so a layout change cannot hide it.
                        const rows = await page.locator('a[href*="/watch/one-piece-xamk74?ep="]').count();
                        expect(rows, 'episode links').toBeGreaterThanOrEqual(100);
                        // On phones the track switcher lives inside the collapsed menu, so the
                        // control only has to exist in the document.
                        expect(await page.getByText(/^DUB$/).count(), 'dub track control').toBeGreaterThan(0);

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
                        expect(await page.locator('main a').count(), 'ranked entries').toBeGreaterThan(2);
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
                        await expect(page.locator('main')).toContainText(/preferences|appearance|theme|sign in|log in/i);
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
                                return box.bottom > 0 && box.top < window.innerHeight && box.right > 0 && box.left < window.innerWidth;
                        };
                        // `complete` only means the bytes arrived; `decode()` waits for the
                        // bitmap, which is what the screenshot actually paints. Background
                        // images (the hero) are fetched separately and settle with the frame.
                        await Promise.all(
                                [...document.images]
                                        .filter(inView)
                                        .map((img) => img.decode().catch(() => undefined))
                        );
                        await document.fonts.ready;
                }),
                page.waitForTimeout(6000)
        ]);
        await page.waitForTimeout(300);
}

// The hero rotates every 6s and relative times re-render on a timer, so a real
// clock makes every run a slightly different picture. Freezing time before load
// pins the first slide and keeps the frame comparable; Playwright still drives
// its own timeouts, only the page's timers stop advancing.
test.beforeEach(async ({ page }) => {
        await page.clock.install({ time: new Date('2026-06-01T12:00:00Z') });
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

                        // A centred layout that overflows the viewport is the responsive
                        // failure this suite exists to catch.
                        const overflow = await page.evaluate(
                                () => document.documentElement.scrollWidth - window.innerWidth
                        );
                        expect(overflow, 'horizontal overflow in px').toBeLessThanOrEqual(1);

                        await expect(page).toHaveScreenshot(`${route.name}.png`, {
                                fullPage: false,
                                mask: [
                                        page.locator('time'),
                                        page.locator('[aria-live]'),
                                        page.locator('[data-visual-volatile]'),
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
