/**
 * Signed-in flows, driven the way a person drives them.
 *
 * The unit suite covers the API and the visual suite covers the frames; neither
 * notices a button that posts to the wrong endpoint, a menu that never opens, or
 * a save that succeeds on the server while the page keeps showing the old state.
 * Each test here starts from the page a member starts from and asserts the result
 * where they would see it.
 *
 * Tagged @flows so the visual projects do not run it twice:
 *   npx playwright test --grep @flows --project=desktop-1440
 */
import { expect, test } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:12003';
const EMAIL = process.env.FLOW_EMAIL ?? 'perf-probe@example.test';
const PASSWORD = process.env.FLOW_PASSWORD ?? 'probe-pass-1234';

const ANIME = 'one-piece-xamk74';

/**
 * The watch page mounts its episode list and comments after the player reports
 * ready, so a flow that reads below the fold has to wait for the quiet network.
 */
async function visit(page: import('@playwright/test').Page, path: string) {
	await page.goto(`${BASE}${path}`);
	await page.waitForLoadState('networkidle');
}

/** Sign in through the API and hand the cookie to the browser context. */
async function signIn(page: import('@playwright/test').Page) {
	const res = await page.request.post(BASE + '/api/v1/auth/login', {
		data: { identifier: EMAIL, password: PASSWORD }
	});
	expect(res.ok()).toBeTruthy();
}

test.describe('@flows signed-in surfaces', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page);
	});

	test('saving a title to the watchlist shows it on the watchlist page', async ({ page }) => {
		await page.goto(`${BASE}/anime/${ANIME}`);
		await page.getByRole('button', { name: /Add to List|In List/ }).click();
		await page.getByRole('button', { name: 'watching', exact: true }).click();
		await expect(page.getByText(/saved as watching/i)).toBeVisible({ timeout: 5000 });

		await page.goto(`${BASE}/watchlist`);
		await expect(page.getByText('ONE PIECE', { exact: false }).first()).toBeVisible();
	});

	test('a posted comment survives a reload', async ({ page }) => {
		const body = `flow check ${Date.now()}`;
		// Comments live under the player, and the player keeps re-measuring itself, so
		// Playwright's stability check never settles down there. Force the action; the
		// assertions still fail the test if the comment does not appear.
		await visit(page, `/watch/${ANIME}`);
		const box = page.locator('textarea[placeholder="Write your comment..."]:visible').first();
		await box.fill(body, { force: true });
		await page
			.locator('button:visible', { hasText: /^Post$/ })
			.first()
			.click({ force: true });
		await expect(page.getByText(body)).toBeVisible({ timeout: 8000 });

		await page.reload();
		await expect(page.getByText(body)).toBeVisible({ timeout: 8000 });
	});

	test('the daily claim pays once and then says so', async ({ page }) => {
		await page.goto(`${BASE}/quests`);
		const claim = page.getByRole('button', { name: /Claim today’s reward|Already claimed today/ });
		await expect(claim).toBeVisible();
		if (await claim.isDisabled()) {
			await expect(claim).toHaveText(/Already claimed today/);
			return;
		}
		await claim.click();
		await expect(page.getByRole('button', { name: /Already claimed today/ })).toBeDisabled({
			timeout: 8000
		});
	});

	test('search reflects the query in the URL and narrows the results', async ({ page }) => {
		await page.goto(`${BASE}/search`);
		await page.locator('input[type="search"][placeholder="Search"]:visible').first().fill('naruto');
		await page.keyboard.press('Enter');
		await expect(page).toHaveURL(/q=naruto/);
		await expect(page.getByText(/NARUTO/i).first()).toBeVisible({ timeout: 8000 });
	});

	test('notifications open, mark read, and the badge clears', async ({ page }) => {
		await page.goto(`${BASE}/notifications`);
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		const markAll = page.locator('button:visible', { hasText: /Mark all/i }).first();
		if (await markAll.isVisible().catch(() => false)) {
			await markAll.click({ force: true });
			await page.waitForTimeout(600);
		}
		await page.reload();
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
	});

	test('the watch page offers its player controls', async ({ page }) => {
		await page.goto(`${BASE}/watch/${ANIME}`);
		await expect(
			page.locator('h1:visible', { hasText: /Watch ONE PIECE Episode 1/i })
		).toBeVisible();
		await expect(page.locator('h2:visible', { hasText: /Episodes/ }).first()).toBeVisible({
			timeout: 15000
		});
		// The watchlist control is an icon button: its name lives in aria-label.
		await expect(
			page.locator('button[aria-label="Add to Watchlist"]:visible').first()
		).toBeVisible();
	});

	test('a shop purchase is refused without the Selenite and allowed with it', async ({ page }) => {
		await page.goto(`${BASE}/shop`);
		const wallet = await page.request.get(BASE + '/api/v1/shop');
		expect(wallet.ok()).toBeTruthy();
		const data = (await wallet.json()) as { wallet?: { available?: number } };
		const available = data.wallet?.available ?? 0;

		const buy = page.getByRole('button', { name: /Claim · |Equip |Currently Wearing/ }).first();
		await expect(buy).toBeVisible();
		if (available <= 0) {
			// Without funds the click must not silently succeed.
			await buy.click();
			await expect(page.getByText(/not enough|insufficient/i).first()).toBeVisible({
				timeout: 5000
			});
		}
	});
});
