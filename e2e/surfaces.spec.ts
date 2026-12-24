/**
 * The three surfaces the deployment report called intermittent: the home hero
 * carousel, the schedule grid, and the anime detail page. Each is asserted at
 * the three widths the site is designed for, because a surface that works at
 * 1440 and dies at 390 is exactly what "intermittent" looked like.
 */
import { expect, test } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:12003';
const ANIME = '/anime/one-piece-xamk74';

const WIDTHS = [
        { name: 'mobile', width: 390, height: 844 },
        { name: 'tablet', width: 768, height: 1024 },
        { name: 'desktop', width: 1440, height: 900 }
] as const;

for (const viewport of WIDTHS) {
        test.describe(`@surfaces ${viewport.name}`, () => {
                test.use({ viewport: { width: viewport.width, height: viewport.height } });

                // Each describe pins its own width, so it runs once, in the project of that name.
                // eslint-disable-next-line no-empty-pattern
test.beforeEach(({}, testInfo) => {
                        test.skip(!testInfo.project.name.startsWith(viewport.name));
                });

                test('home hero carries slides and advances with its controls', async ({ page }) => {
                        const errors: string[] = [];
                        page.on('pageerror', (error) => errors.push(String(error)));

                        await page.goto(`${BASE}/home`, { waitUntil: 'load' });

                        const carousel = page.getByRole('region', { name: 'Hero carousel' });
                        await expect(carousel).toBeVisible();

                        const art = carousel.locator(viewport.name === 'mobile' ? '.hero-art--mobile' : '.hero-art--desktop');
                        expect(await art.count()).toBeGreaterThan(1);

                        const activeIndex = () =>
                                art.evaluateAll((nodes) =>
                                        nodes.findIndex((node) => getComputedStyle(node).opacity === '1')
                                );

                        const first = await activeIndex();
                        expect(first).toBeGreaterThanOrEqual(0);
                        // The hero advances from its own controls (the reference carousel has no
                        // autonomous timer); clicking Next must move the active slide.
                        await page.getByRole('button', { name: 'Next slide' }).click();
                        await expect.poll(activeIndex, { timeout: 5000 }).not.toBe(first);
                        expect(errors, errors.join('\n')).toEqual([]);
                });

                test('schedule lists this week with entries per day', async ({ page }) => {
                        await page.goto(`${BASE}/schedule`, { waitUntil: 'load' });

                        await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
                        expect(await page.locator('main a[href^="/anime/"]').count()).toBeGreaterThan(10);
                        await expect(page.locator('main a[href^="/anime/"]').first()).toHaveAttribute('href', /^\/anime\//);
                });

                test('anime detail renders its facts and episode count', async ({ page }) => {
                        const errors: string[] = [];
                        page.on('pageerror', (error) => errors.push(String(error)));

                        await page.goto(`${BASE}${ANIME}`, { waitUntil: 'load' });

                        await expect(page.getByRole('heading', { level: 1 })).toContainText(/one piece/i);
                        await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible();
                        // The facts strip is what went blank when the detail payload failed. Each
                        // label exists twice, once per breakpoint, and only one of the pair is shown.
                        await expect(page.locator('p:visible').filter({ hasText: /^Episodes$/ }).first()).toBeVisible();
                        await expect(page.getByText(/Gold Roger/).filter({ visible: true }).first()).toBeVisible();
                        expect(errors, errors.join('\n')).toEqual([]);
                });
        });
}
