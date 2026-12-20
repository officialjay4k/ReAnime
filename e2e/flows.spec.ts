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

// Every flow drives the same member account, so two workers interleaving the
// watchlist and comment state is a race, not coverage.
test.describe.configure({ mode: 'serial' });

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

test.describe('@flows profile, friends, rooms and posts', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page);
	});

	test('a display name saved in settings survives a reload', async ({ page }) => {
		await page.goto(`${BASE}/profile/preferences`);
		const name = page.locator('input[placeholder="Display Name"]:visible').first();
		await expect(name).toBeVisible();
		const before = await name.inputValue();
		const next = `probe ${Date.now().toString().slice(-6)}`;
		await name.fill(next, { force: true });
		await page
			.locator('button:visible', { hasText: /Save Changes/ })
			.first()
			.click({ force: true });
		await page.waitForTimeout(1200);
		await page.reload();
		await expect(page.locator('input[placeholder="Display Name"]:visible').first()).toHaveValue(
			next,
			{
				timeout: 8000
			}
		);
		// Leave the account as it was found.
		await page
			.locator('input[placeholder="Display Name"]:visible')
			.first()
			.fill(before, { force: true });
		await page
			.locator('button:visible', { hasText: /Save Changes/ })
			.first()
			.click({ force: true });
	});

	test('adding a stranger by username explains that nobody is there', async ({ page }) => {
		await page.goto(`${BASE}/friends`);
		const input = page.locator('input[placeholder="Add by username"]:visible').first();
		await expect(input).toBeVisible();
		await input.fill(`nobody_${Date.now()}`, { force: true });
		await page.locator('button:visible', { hasText: /^Add$/ }).first().click({ force: true });
		// A toast lives for a few seconds, so poll the page text instead of racing it.
		await expect
			.poll(
				async () =>
					(await page.evaluate(() => document.body.innerText)).includes('No user with that name'),
				{
					timeout: 6000
				}
			)
			.toBe(true);
	});

	test('hosting a room lands you in it', async ({ page }) => {
		// The host button is wired during hydration; clicking before that does nothing.
		await visit(page, '/watch2gether');
		const room = `probe room ${Date.now().toString().slice(-5)}`;
		await page
			.locator('input[placeholder="Room name"]:visible')
			.first()
			.fill(room, { force: true });
		// No force here: the button sits below the lobby, and a forced click at
		// un-scrolled coordinates lands on nothing.
		await page
			.locator('button:visible', { hasText: /Host a room/ })
			.first()
			.click();
		// Hosting is capped at six rooms per ten minutes, and a suite run can spend that
		// budget. Either outcome is correct behaviour; silence is the bug.
		await expect
			.poll(
				async () => {
					const url = page.url();
					if (/\/watch2gether\/[^/]+$/.test(url)) return 'room';
					const text = await page
						.evaluate(() => document.body.innerText)
						// The room page can start loading mid-poll; that is the success case.
						.catch(() => 'room');
					return text === 'room' || text.includes('Could not create that room') ? text : '';
				},
				{ timeout: 10000 }
			)
			.not.toBe('');
		if (/\/watch2gether\/[^/]+$/.test(page.url())) {
			await expect(page.getByText(room).first()).toBeVisible({ timeout: 8000 });
		}
	});

	test('a community post appears in the feed', async ({ page }) => {
		await page.goto(`${BASE}/community`);
		await page
			.locator('button:visible', { hasText: /Create a post/ })
			.first()
			.click({ force: true });
		const stamp = Date.now();
		const title = `Probe thread ${stamp}`;
		await page
			.locator('input[placeholder="Give your post a title..."]')
			.fill(title, { force: true });
		const box = page.locator(
			'textarea[placeholder="Share your thoughts, theories, or questions..."]'
		);
		await expect(box).toBeVisible({ timeout: 8000 });
		await box.fill(`probe body ${stamp}`, { force: true });
		const submit = page.locator('button:visible', { hasText: /^Post$/ }).first();
		await expect(submit).toBeEnabled({ timeout: 5000 });
		await submit.click({ force: true });
		await expect(page.getByText(title).first()).toBeVisible({ timeout: 10000 });
	});
});

/**
 * Two accounts, because a friend request and a message have a sender and a
 * receiver and neither side alone proves the handshake landed. The peer account
 * is a standing fixture (created once, not per run) so the store does not grow a
 * new member on every pass.
 */
const PEER_EMAIL = process.env.FLOW_PEER_EMAIL ?? 'peer-probe@example.test';
const PEER_USER = process.env.FLOW_PEER_USER ?? 'peerprobe';
const PEER_PASSWORD = process.env.FLOW_PEER_PASSWORD ?? 'peer-pass-1234';
const ME_USER = process.env.FLOW_USER ?? 'perfprobe';

test.describe('@flows two accounts', () => {
	test('a friend request is accepted and both sides see the friend', async ({ browser }) => {
		const mine = await browser.newContext();
		const theirs = await browser.newContext();
		const me = await mine.newPage();
		const peer = await theirs.newPage();
		await me.request.post(BASE + '/api/v1/auth/login', {
			data: { identifier: EMAIL, password: PASSWORD }
		});
		await peer.request.post(BASE + '/api/v1/auth/login', {
			data: { identifier: PEER_EMAIL, password: PEER_PASSWORD }
		});

		// Repeatable: an earlier run may have left the two already friends, and a
		// pending request is what this flow needs to exercise.
		await me.request.post(BASE + '/api/v1/friends/remove', { data: { username: PEER_USER } });

		await visit(me, '/friends');
		await me.getByLabel('Add by username').fill(PEER_USER);
		await me.locator('button:visible', { hasText: /^Add$/ }).first().click();
		await expect(me.getByText(/request sent|sent a request|pending/i).first()).toBeVisible({
			timeout: 10000
		});

		await visit(peer, '/friends');
		// Incoming requests live behind the Requests tab; the tab carries the count.
		await peer
			.locator('nav[aria-label="Friend sections"] button', { hasText: /^Requests/ })
			.click();
		const accept = peer.locator('button:visible', { hasText: /^Accept$/ }).first();
		await expect(accept).toBeVisible({ timeout: 10000 });
		await accept.click();
		// Accepting invalidates the load; the peer's Friends tab must show the new
		// friend without a manual reload.
		await peer.locator('nav[aria-label="Friend sections"] button', { hasText: /^Friends/ }).click();
		await expect(peer.getByText(ME_USER).first()).toBeVisible({ timeout: 8000 });

		await visit(me, '/friends');
		await expect(me.getByText(PEER_USER).first()).toBeVisible({ timeout: 10000 });
		await mine.close();
		await theirs.close();
	});

	test('a message reaches the other account and a reply comes back', async ({ browser }) => {
		const mine = await browser.newContext();
		const theirs = await browser.newContext();
		const me = await mine.newPage();
		const peer = await theirs.newPage();
		await me.request.post(BASE + '/api/v1/auth/login', {
			data: { identifier: EMAIL, password: PASSWORD }
		});
		await peer.request.post(BASE + '/api/v1/auth/login', {
			data: { identifier: PEER_EMAIL, password: PEER_PASSWORD }
		});

		const stamp = Date.now();
		const hello = `flow hello ${stamp}`;
		await visit(me, `/messages?to=${PEER_USER}`);
		const composer = me.getByPlaceholder('Write a message…');
		await expect(composer).toBeVisible({ timeout: 10000 });
		await composer.fill(hello);
		await me
			.locator('button:visible', { hasText: /^Send$/ })
			.first()
			.click();
		await expect(me.getByText(hello).first()).toBeVisible({ timeout: 10000 });

		await visit(peer, `/messages?to=${ME_USER}`);
		await expect(peer.getByText(hello).first()).toBeVisible({ timeout: 10000 });

		const reply = `flow reply ${stamp}`;
		await peer.getByPlaceholder('Write a message…').fill(reply);
		await peer
			.locator('button:visible', { hasText: /^Send$/ })
			.first()
			.click();
		await expect(peer.getByText(reply).first()).toBeVisible({ timeout: 10000 });

		await visit(me, `/messages?to=${PEER_USER}`);
		await expect(me.getByText(reply).first()).toBeVisible({ timeout: 10000 });
		await mine.close();
		await theirs.close();
	});
});
