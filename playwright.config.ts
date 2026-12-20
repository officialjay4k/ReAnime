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

// The suite never needs a database of its own, and an inherited DATABASE_URL is
// how a signup once landed in production: the server the config starts blanks it,
// and so does the test process.
delete process.env.DATABASE_URL;
delete process.env.PG_SCHEMA;

/** A local target gets a server we start; a deployed host is already running. */
const localTarget = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(
	process.env.BASE_URL ?? process.env.VISUAL_BASE_URL ?? 'http://127.0.0.1:12003'
);

export default defineConfig({
	testDir: './e2e',
	globalSetup: './e2e/global-setup.ts',
	globalTeardown: './e2e/global-teardown.ts',
	// `DATABASE_URL` is blanked deliberately: with it set, every signup the flow
	// tests make lands in the production document.
	webServer: localTarget
		? {
				command: 'node server.js',
				url: 'http://127.0.0.1:12003/api/v1/health',
				reuseExistingServer: true,
				timeout: 120_000,
				env: {
					DATABASE_URL: '',
					REANIME_DATA_DIR: '.tmp/e2e-store',
					// Enables POST /api/v1/test/account-delete so a flow can remove the
					// accounts it made; the route answers 404 without it.
					REANIME_TEST_STORE: '1',
					ALLOW_TEST_EMAILS: '1',
					PORT: '12003',
					HOST: '127.0.0.1'
				}
			}
		: undefined,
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
			use: {
				...devices['Desktop Chrome'],
				viewport: { width: 390, height: 844 },
				isMobile: true,
				hasTouch: true
			}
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
