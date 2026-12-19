import { defineConfig, devices } from '@playwright/test';

/**
 * Visual regression against the deployed site.
 *
 * `VISUAL_BASE_URL` points the same suite at a preview (`http://localhost:12001`
 * or a pull-request deployment); the default is the production host so the
 * daily run catches whatever actually shipped.
 *
 * Baselines are per platform: they are generated on Linux (CI and the docker
 * image), so a macOS developer regenerating them writes `-darwin` copies that
 * CI ignores rather than diffs it fails on.
 */
const baseURL = process.env.VISUAL_BASE_URL ?? 'https://ch.4kun.top';

export default defineConfig({
        testDir: './e2e',
        fullyParallel: true,
        forbidOnly: Boolean(process.env.CI),
        retries: process.env.CI ? 1 : 0,
        workers: process.env.CI ? 2 : undefined,
        timeout: 90_000,
        reporter: process.env.CI
                ? [['github'], ['list'], ['html', { open: 'never' }]]
                : [['list'], ['html', { open: 'never' }]],
        expect: {
                timeout: 25_000,
                toHaveScreenshot: {
                        animations: 'disabled',
                        caret: 'hide',
                        scale: 'css',
                        // With the clock frozen in the spec the frame is reproducible; what
                        // is left is anti-aliasing noise and the odd re-encoded cover.
                        maxDiffPixelRatio: 0.02,
                        threshold: 0.2
                }
        },
        use: {
                baseURL,
                deviceScaleFactor: 1,
                colorScheme: 'dark',
                locale: 'en-US',
                timezoneId: 'UTC',
                extraHTTPHeaders: { 'Accept-Language': 'en-US,en;q=0.9' },
                trace: 'retain-on-failure',
                screenshot: 'only-on-failure',
                video: 'off'
        },
        projects: [
                {
                        name: 'mobile-390',
                        use: { ...devices['Desktop Chrome'], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true }
                },
                {
                        name: 'tablet-768',
                        use: { ...devices['Desktop Chrome'], viewport: { width: 768, height: 1024 }, hasTouch: true }
                },
                {
                        name: 'desktop-1440',
                        use: { ...devices['Desktop Chrome'], viewport: { width: 1440, height: 900 } }
                }
        ]
});
