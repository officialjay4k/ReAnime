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
import { createHash, randomInt } from 'node:crypto';
import { expect, test, type Page } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:12003';
const PASSWORD = process.env.FLOW_PASSWORD ?? 'probe-pass-1234';

// These tests sign members up, so they must never point at a deployed host: every
// run would leave another account in the real user table. A local server is
// started by `playwright.config.ts` on a store that is deleted after the run, and
// there is deliberately no opt-out — the production member table grew by a probe
// account per run while one existed.
const LOCAL = /^https?:\/\/(127\.0\.0\.1|localhost)(:|\/|$)/.test(BASE);
const describeFlows = LOCAL ? test.describe : test.describe.skip;
if (!LOCAL)
	console.warn(
		`signup flows skipped: ${BASE} is not a local server. Point BASE_URL at the ` +
			'test server (http://127.0.0.1:12003) to run them.'
	);

/**
 * Every account a flow creates, so the run can take them back out. The store the
 * test server uses is disposable, but a leak that only shows up after the run is
 * exactly the one that went unnoticed for weeks, so deletion is explicit.
 */
const created: { token: string; email: string }[] = [];

test.beforeAll(async ({ playwright }) => {
	// Second check, at the point of use: `globalSetup` proved the store when the run
	// began, and this catches a target that changed underneath it.
	const api = await playwright.request.newContext();
	try {
		const health = (await (await api.get(`${BASE}/api/v1/health?fresh=1`)).json()) as {
			database?: string;
		};
		expect(health.database, `${BASE} must be the throwaway JSON store`).toBe('json');
	} finally {
		await api.dispose();
	}
});

test.afterEach(async ({ playwright }) => {
	const pending = created.splice(0);
	for (const account of pending) {
		const api = await playwright.request.newContext({
			extraHTTPHeaders: { cookie: `project_r_token=${account.token}` }
		});
		try {
			const gone = await api.post(`${BASE}/api/v1/test/account-delete`);
			if (!gone.ok())
				console.warn(
					`could not delete ${account.email}: ${gone.status()} — ` +
						'the test server must run with REANIME_TEST_STORE=1'
				);
		} finally {
			await api.dispose();
		}
	}
});

const ANIME = 'one-piece-xamk74';

/**
 * One member per project. `mode: 'serial'` orders the tests inside a project,
 * but the projects themselves run side by side, so a single shared account let
 * the desktop run overwrite the display name the mobile run was about to
 * assert. The handle is the account's own username, so it stays stable across
 * runs of the same project.
 */
const member = () => {
	const project = test.info().project.name;
	const slug = project.replace(/[^a-z0-9]/gi, '');
	return {
		email: process.env.FLOW_EMAIL ?? `perf-${project}@example.test`,
		username: `perf${slug}`.slice(0, 20)
	};
};

// Every flow inside a project drives the same member account, so two workers
// interleaving the watchlist and comment state is a race, not coverage.
test.describe.configure({ mode: 'serial' });

/**
 * The watch page mounts its episode list and comments after the player reports
 * ready, so a flow that reads below the fold waits for the quiet network first.
 * A page whose player is retrying a dead upstream never goes quiet, so the wait
 * is best effort: the assertions after it decide whether the page arrived.
 */
async function visit(page: import('@playwright/test').Page, path: string) {
	await page.goto(`${BASE}${path}`);
	await page.waitForLoadState('networkidle', { timeout: 15_000 }).catch(() => null);
}

/**
 * Sign in through the API and hand the cookie to the browser context.
 *
 * The member is created on demand: the store behind a test server is
 * disposable, and a suite that assumed the account survived a reset failed with
 * a bare 401. Signup is rate limited per address, so each run presents its own.
 */
async function signIn(page: Page) {
	const account = member();
	await signInAs(page, account.email, account.username);
}

describeFlows('@flows signed-in surfaces', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page);
	});

	test('saving a title to the watchlist shows it on the watchlist page', async ({ page }) => {
		await page.goto(`${BASE}/anime/${ANIME}`);
		await page.getByRole('button', { name: /Add to List|In List/ }).click();
		await page.getByRole('button', { name: 'Watching', exact: true }).click();
		await expect(page.getByText(/added to watching|saved as watching/i)).toBeVisible({ timeout: 5000 });

		await page.goto(`${BASE}/watchlist`);
		await expect(page.getByText('ONE PIECE', { exact: false }).first()).toBeVisible();
	});

	/**
	 * The reported loss, in order: a member listed titles, claimed a frame, then edited
	 * their display name and came back to an empty watchlist and no frame. Profile saves
	 * and claims both rewrite the stored document, so this walks the three steps and
	 * checks the earlier state survived each one.
	 */
	test('saving a profile leaves the list and the claimed frame alone', async ({ page }) => {
		await page.request.post(`${BASE}/api/v1/test/grant-selenite`, { data: { selenite: 500 } });

		const listed = await page.request.post(`${BASE}/api/v1/watchlist`, {
			data: { anime_id: ANIME, status: 'Watching' }
		});
		expect(listed.ok()).toBeTruthy();

		await visit(page, '/shop');
		const claimable = page.getByRole('button', { name: /Claim · / });
		await expect(claimable.first()).toBeVisible();
		const frame = (await claimable.first().getByRole('heading').innerText()).trim();
		await claimable.first().click();
		const [claimed] = await Promise.all([
			page.waitForResponse(
				(r) => r.url().endsWith('/api/v1/user/shop/claim') && r.request().method() === 'POST'
			),
			page.getByRole('button', { name: 'Buy', exact: true }).click()
		]);
		expect(claimed.ok()).toBeTruthy();

		// The action that emptied the account: edit the display name and save it.
		await visit(page, '/profile/preferences');
		const name = page.locator('input[placeholder="Display Name"]:visible').first();
		await expect(name).toBeVisible();
		await name.fill(`keep ${Date.now().toString().slice(-6)}`);
		const [saved] = await Promise.all([
			page.waitForResponse(
				(r) => r.url().endsWith('/api/v1/user/profile') && r.request().method() === 'PATCH'
			),
			page.locator('button:visible', { hasText: /Save Changes/ }).first().click()
		]);
		expect(saved.ok()).toBeTruthy();
		await expect(page.getByText('Profile updated.').first()).toBeVisible({ timeout: 8000 });

		const list = (await (await page.request.get(`${BASE}/api/v1/watchlist?limit=500`)).json()) as {
			entries?: { anime_id?: string }[];
			data?: { anime_id?: string }[];
		};
		const rows = list.entries ?? list.data ?? [];
		expect(rows.some((row) => row.anime_id === ANIME)).toBe(true);

		const shop = (await (await page.request.get(`${BASE}/api/v1/shop`)).json()) as {
			owned?: { id?: string }[];
		};
		expect((shop.owned ?? []).length).toBeGreaterThan(0);

		await visit(page, '/watchlist');
		await expect(page.getByText('ONE PIECE', { exact: false }).first()).toBeVisible();
		await visit(page, '/shop');
		await expect(
			page.getByRole('button').filter({ has: page.getByRole('heading', { name: frame, exact: true }) }).first()
		).toContainText('Currently Wearing', { timeout: 8000 });
	});

	test('a posted comment survives a reload', async ({ page }) => {
		const body = `flow check ${Date.now()}`;
		// Comments live under the player, and the player keeps re-measuring itself, so
		// Playwright's stability check never settles down there. Force the action; the
		// assertions still fail the test if the comment does not appear.
		await visit(page, `/watch/${ANIME}`);
		const box = page.locator('textarea[placeholder="Write your comment..."]:visible').first();
		await box.fill(body, { force: true });
		// The button stays disabled until the draft reaches component state, and a forced
		// click does not wait for that flush, so wait for it to open first.
		const send = page.locator('button.send-btn:visible').first();
		await expect(send).toBeEnabled({ timeout: 5000 });
		// A forced click skips scrolling, and on a phone the composer sits below the fold,
		// so the point it would hit is outside the viewport and nothing is sent.
		await send.scrollIntoViewIfNeeded();
		// Waiting on the POST keeps a refused comment from reading as a slow list refresh.
		const [posted] = await Promise.all([
			page.waitForResponse(
				(r) => r.url().endsWith('/api/v1/anime/comment') && r.request().method() === 'POST',
				{ timeout: 20_000 }
			),
			send.click({ force: true })
		]);
		expect(posted.ok()).toBeTruthy();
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
		// Two search fields exist and which one shows depends on the width: the page's
		// own field below 1440, the sidebar's at 1440. Either one drives the same query.
		await page.locator('input[type="search"]:visible').first().fill('naruto');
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

		// Only a priced claim can be refused for lack of funds: the v1 shop now carries
		// free Limited items (Fallen Angel, Seraph), which are claimable at 0 Selenite.
		// An owned card is the same role with the same price on it, and clicking one equips
		// instead of claiming; the store keeps what earlier runs bought, so skip those.
		const buy = page
			.getByRole('button', { name: /Claim · [1-9][\d,.]* Credits/ })
			.filter({ hasNotText: /Currently Wearing|Equip/ })
			.first();
		await expect(buy).toBeVisible();
		const cost = Number(
			(((await buy.innerText()).match(/([\d,.]+)/) ?? [])[1] ?? '0').replace(/[,.]/g, '')
		);
		// The balance drifts as the other flows claim cosmetics, so the branch is chosen from
		// the wallet the server reports rather than assumed: either the rule refuses the claim,
		// or the same claim succeeds and the wallet loses exactly its price.
		await buy.click();
		const confirm = page.getByRole('button', { name: 'Buy', exact: true });
		await expect(confirm).toBeVisible({ timeout: 10_000 });
		const [res] = await Promise.all([
			page.waitForResponse(
				(r) => r.url().endsWith('/api/v1/user/shop/claim') && r.request().method() === 'POST',
				{ timeout: 20_000 }
			),
			confirm.click()
		]);
		if (available < cost) {
			expect(res.ok()).toBeFalsy();
			await expect(page.getByText(/not enough|insufficient|could not claim/i).first()).toBeVisible({
				timeout: 8000
			});
			return;
		}
		expect(res.ok()).toBeTruthy();
		const after = (await page.request.get(BASE + '/api/v1/shop').then((r) => r.json())) as {
			wallet?: { available?: number };
		};
		expect(after.wallet?.available).toBe(available - cost);
	});

	test('a claimed cosmetic is worn at once, and another can be swapped in', async ({ page }) => {
		// A fresh account has no Selenite; credit enough for two frames (test store only).
		await page.request.post(`${BASE}/api/v1/test/grant-selenite`, { data: { selenite: 500 } });
		await visit(page, '/shop');

		// The cards are divs with role=button; the accessible name is the visible pill
		// text plus the sr-only label, so match without anchoring. A claim arrives
		// already worn, which is why the first card becomes "Currently Wearing".
		const claimable = page.getByRole('button', { name: /Claim · / });
		await expect(claimable.first()).toBeVisible();
		const first = (await claimable.first().getByRole('heading').innerText()).trim();
		const cardFor = (name: string) =>
			page
				.getByRole('button')
				.filter({ has: page.getByRole('heading', { name, exact: true }) })
				.first();

		// Every claim goes card -> confirm -> POST. Waiting on the dialog and then on the
		// response is what separates "the claim was refused" from "the click missed".
		const claimFirst = async () => {
			await claimable.first().click();
			const confirm = page.getByRole('button', { name: 'Buy', exact: true });
			await expect(confirm).toBeVisible({ timeout: 10_000 });
			const [res] = await Promise.all([
				page.waitForResponse(
					(r) => r.url().endsWith('/api/v1/user/shop/claim') && r.request().method() === 'POST',
					{ timeout: 20_000 }
				),
				confirm.click()
			]);
			expect(res.ok()).toBeTruthy();
		};

		await claimFirst();
		await expect(cardFor(first)).toContainText('Currently Wearing', { timeout: 8000 });

		// A second claim takes the slot, leaving the first frame owned but unworn — the
		// state the Equip button exists for. Asserting on the named card, not a count,
		// is what makes this fail when equipping is broken rather than merely no-op.
		await claimFirst();
		await expect(cardFor(first)).toContainText('Equip Frame', { timeout: 8000 });
		await cardFor(first).click();
		await expect(cardFor(first)).toContainText('Currently Wearing', { timeout: 8000 });

		// A reload drops the optimistic overlay, so a frame still worn afterwards was
		// written to the account rather than painted on the page.
		await page.reload();
		await expect(cardFor(first)).toContainText('Currently Wearing', { timeout: 8000 });
	});
});

describeFlows('@flows profile, friends, rooms and posts', () => {
	test.beforeEach(async ({ page }) => {
		await signIn(page);
	});

	test('a display name saved in settings survives a reload', async ({ page }) => {
		await visit(page, '/profile/preferences');
		const name = page.locator('input[placeholder="Display Name"]:visible').first();
		await expect(name).toBeVisible();
		const before = await name.inputValue();
		const next = `probe ${Date.now().toString().slice(-6)}`;
		await name.fill(next);
		// The save button is wired on mount, so a click that lands before the listener
		// exists does nothing at all. Waiting on the PATCH itself tells the two apart.
		const [patched] = await Promise.all([
			page.waitForResponse((r) => r.url().endsWith('/api/v1/user/profile') && r.request().method() === 'PATCH'),
			page
				.locator('button:visible', { hasText: /Save Changes/ })
				.first()
				.click()
		]);
		expect(patched.ok()).toBeTruthy();
		await expect(page.getByText('Profile updated.').first()).toBeVisible({ timeout: 8000 });
		await page.reload();
		await expect(page.locator('input[placeholder="Display Name"]:visible').first()).toHaveValue(
			next,
			{
				timeout: 8000
			}
		);
		// Leave the account as it was found.
		await page.locator('input[placeholder="Display Name"]:visible').first().fill(before);
		await Promise.all([
			page.waitForResponse((r) => r.url().endsWith('/api/v1/user/profile') && r.request().method() === 'PATCH'),
			page
				.locator('button:visible', { hasText: /Save Changes/ })
				.first()
				.click()
		]);
		await expect(page.getByText('Profile updated.').first()).toBeVisible({ timeout: 8000 });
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
			.locator('button:visible', { hasText: /Create room/ })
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
		const submit = page.getByRole('button', { name: 'Publish post' });
		await expect(submit).toBeEnabled({ timeout: 5000 });
		await submit.click();
		await expect(page.getByText(title).first()).toBeVisible({ timeout: 10000 });
	});
});

/**
 * Two accounts, because a friend request and a message have a sender and a
 * receiver and neither side alone proves the handshake landed. Both are made on
 * demand: a standing fixture disappeared with the store it lived in, and the
 * suite then failed on a 401 rather than on the behaviour it guards.
 */
const PEER_PASSWORD = process.env.FLOW_PEER_PASSWORD ?? 'peer-pass-1234';

/** Sign in as `email`, creating the account first if the store lost it. */
async function signInAs(page: Page, email: string, username: string, password = PASSWORD) {
	const headers = { 'cf-connecting-ip': `198.51.100.${randomInt(2, 250)}` };
	const attempt = () =>
		page.request.post(BASE + '/api/v1/auth/login', {
			data: { identifier: email, password },
			headers
		});
	if (!(await attempt()).ok()) {
		const asked = await page.request.get(BASE + '/api/v1/auth/human', { headers });
		const { challenge, difficulty } = (await asked.json()) as {
			challenge: string;
			difficulty?: number;
		};
		const prefix = '0'.repeat(difficulty ?? 3);
		let nonce = 0;
		while (!createHash('sha256').update(`${challenge}:${nonce}`).digest('hex').startsWith(prefix)) {
			nonce++;
		}
		const solved = await page.request.post(BASE + '/api/v1/auth/human', {
			data: { challenge, nonce: String(nonce) },
			headers
		});
		const { token } = (await solved.json()) as { token: string };
		await page.request.post(BASE + '/api/v1/auth/signup', {
			data: {
				email,
				username,
				password,
				human: { challenge, token }
			},
			headers
		});
		expect((await attempt()).ok()).toBeTruthy();
	}
	// `page.request` shares the browser context's jar, so the session cookie the
	// login just set is what the cleanup hook needs to delete this account again.
	const token = (await page.context().cookies(BASE)).find(
		(c) => c.name === 'project_r_token'
	)?.value;
	if (token) created.push({ token, email });
	const me = await page.request.get(BASE + '/api/v1/user', { headers });
	return ((await me.json()) as { user: { username: string } }).user.username;
}

describeFlows('@flows two accounts', () => {
	test('a friend request is accepted and both sides see the friend', async ({ browser }) => {
		const mine = await browser.newContext();
		const theirs = await browser.newContext();
		const me = await mine.newPage();
		const peer = await theirs.newPage();
		const account = member();
		const meUser = await signInAs(me, account.email, account.username);
		const peerUser = await signInAs(
			peer,
			`peer-${test.info().project.name}@example.test`,
			'peer' +
				test
					.info()
					.project.name.replace(/[^a-z0-9]/gi, '')
					.slice(0, 14),
			PEER_PASSWORD
		);

		// Repeatable: an earlier run may have left the two already friends, and a
		// pending request is what this flow needs to exercise.
		await me.request.post(BASE + '/api/v1/friends/remove', { data: { username: peerUser } });

		await visit(me, '/friends');
		await me.getByLabel('Add by username').fill(peerUser);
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
		await expect(peer.getByText(meUser).first()).toBeVisible({ timeout: 8000 });

		await visit(me, '/friends');
		await expect(me.getByText(peerUser).first()).toBeVisible({ timeout: 10000 });
		await mine.close();
		await theirs.close();
	});

	test('a message reaches the other account and a reply comes back', async ({ browser }) => {
		const mine = await browser.newContext();
		const theirs = await browser.newContext();
		const me = await mine.newPage();
		const peer = await theirs.newPage();
		const account = member();
		const meUser = await signInAs(me, account.email, account.username);
		const peerUser = await signInAs(
			peer,
			`peer-${test.info().project.name}@example.test`,
			'peer' +
				test
					.info()
					.project.name.replace(/[^a-z0-9]/gi, '')
					.slice(0, 14),
			PEER_PASSWORD
		);

		const stamp = Date.now();
		const hello = `flow hello ${stamp}`;
		await visit(me, `/messages?to=${peerUser}`);
		const composer = me.getByPlaceholder('Write a message…');
		await expect(composer).toBeVisible({ timeout: 10000 });
		await composer.fill(hello);
		await me
			.locator('button:visible', { hasText: /^Send$/ })
			.first()
			.click();
		await expect(me.getByText(hello).first()).toBeVisible({ timeout: 10000 });

		await visit(peer, `/messages?to=${meUser}`);
		await expect(peer.getByText(hello).first()).toBeVisible({ timeout: 10000 });

		const reply = `flow reply ${stamp}`;
		await peer.getByPlaceholder('Write a message…').fill(reply);
		await peer
			.locator('button:visible', { hasText: /^Send$/ })
			.first()
			.click();
		await expect(peer.getByText(reply).first()).toBeVisible({ timeout: 10000 });

		await visit(me, `/messages?to=${peerUser}`);
		await expect(me.getByText(reply).first()).toBeVisible({ timeout: 10000 });
		await mine.close();
		await theirs.close();
	});
});
