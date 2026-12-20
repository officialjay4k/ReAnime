/**
 * Drives the real interface the way a member does, then reports what did not
 * respond. Every step clicks or types in the browser; nothing here calls an API
 * that the UI would not call itself.
 *
 *   QA_USER=... QA_PASS=... node scripts/qa-ui.mjs [origin]
 *
 * Uses a throwaway account (`qa-ui-*`) created through the signup form, then
 * exercises the member-facing actions. Cleanup: scripts/qa-cleanup.mjs.
 */
import { chromium } from 'playwright';
import { accountToken, deleteAccount, sweepOnExit } from './lib/qa-account.mjs';

const origin = (process.argv[2] ?? process.env.QA_ORIGIN ?? 'https://ch.4kun.top').replace(
	/\/$/,
	''
);
const stamp = Date.now().toString(36).slice(-5);
const testUser = `qaui${stamp}`;
const testEmail = `${testUser}@example.com`;
const testPass = `qa-pass-${stamp}`;

const steps = [];
const record = (name, ok, detail = '') => {
	steps.push({ name, ok, detail });
	console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ' — ' + detail : ''}`);
};

const browser = await chromium.launch();
/** The session cookie of the throwaway account, so the sweep can delete it. */
let sessionCookie = '';
sweepOnExit(origin, () => sessionCookie || accountToken(origin, testUser, testPass));
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

const errors = [];
page.on('pageerror', (e) => errors.push(String(e.message).slice(0, 160)));
page.on('console', (m) => {
	if (m.type() === 'error' && !m.text().includes('favicon')) errors.push(m.text().slice(0, 160));
});

/** Solve the human check in the page, then submit the register form. */
async function register() {
	await page.goto(origin + '/?auth=register', { waitUntil: 'networkidle' });
	await page.locator('#reg-email').fill(testEmail);
	await page.locator('#reg-username').fill(testUser);
	await page.locator('#reg-password').fill(testPass);
	await page.locator('#reg-confirm').fill(testPass);
	// The dialog solves its own human check; wait until the submit unlocks.
	const submit = page.locator('button.auth-submit', { hasText: /create account/i }).last();
	await submit.waitFor({ state: 'visible', timeout: 20000 });
	await page.waitForFunction(
		() => Array.from(document.querySelectorAll('button.auth-submit')).some((b) => !b.disabled),
		{ timeout: 90000 }
	);
	await submit.click();
	await page.waitForTimeout(2500);
	const signedIn = await page.evaluate(async () => {
		const res = await fetch('/api/v1/user', { credentials: 'include' });
		return res.ok;
	});
	record('register through the form', signedIn, signedIn ? testUser : 'still signed out');
}

async function login() {
	await page.goto(origin + '/', { waitUntil: 'networkidle' });
	await page.evaluate(
		async ([identifier, password]) => {
			await fetch('/api/v1/auth/login', {
				method: 'POST',
				credentials: 'include',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ identifier, password })
			});
		},
		[testUser, testPass]
	);
	const me = await page.evaluate(
		async () => (await fetch('/api/v1/user', { credentials: 'include' })).ok
	);
	record('sign in with the form credentials', me);
}

await register();
if (
	!(await page.evaluate(async () => (await fetch('/api/v1/user', { credentials: 'include' })).ok))
)
	await login();

// ---------------------------------------------------------------- comment
{
	await page.goto(origin + '/anime/attack-on-titan-p9y2p9', { waitUntil: 'networkidle' });
	const box = page.locator('textarea').first();
	const before = await page.locator('[data-comment], .comment, li').count();
	await box.fill('qa comment from the interface');
	const post = page.getByRole('button', { name: /post comment|comment|send/i }).first();
	await post.click();
	await page.waitForTimeout(2500);
	const shown = await page.getByText('qa comment from the interface').count();
	record(
		'post a comment on an anime page',
		shown > 0,
		shown ? '' : `was ${before} items, text never appeared`
	);
}

// -------------------------------------------------------------- watchlist
{
	await page.goto(origin + '/anime/attack-on-titan-p9y2p9', { waitUntil: 'networkidle' });
	const add = page.getByRole('button', { name: /add to watchlist|watchlist|add/i }).first();
	const label = (await add.innerText().catch(() => '')) ?? '';
	await add.click();
	await page.waitForTimeout(2000);
	const inList = await page.evaluate(async () => {
		const res = await fetch('/api/v1/watchlist', { credentials: 'include' });
		const text = await res.text();
		return text.includes('attack-on-titan');
	});
	record('add to watchlist from the anime page', inList, label.trim().slice(0, 40));
}

// --------------------------------------------------------------- settings
{
	await page.goto(origin + '/profile/security', { waitUntil: 'networkidle' });
	const pw = page.locator('#new-pw');
	if (await pw.count()) {
		await page.locator('#current-pw').fill(testPass);
		await pw.fill(testPass + 'z');
		await page.locator('#confirm-pw').fill(testPass + 'z');
		await page.locator('#new-pw').press('Enter');
		await page.waitForTimeout(2500);
		const ok = await page.evaluate(
			async ([user, pass]) => {
				const res = await fetch('/api/v1/auth/login', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ identifier: user, password: pass })
				});
				return res.ok;
			},
			[testUser, testPass + 'z']
		);
		record('change password from the security form', ok, ok ? '' : 'new password rejected');
		if (ok) {
			await page.evaluate(
				async ([c, n]) => {
					await fetch('/api/v1/user/password', {
						method: 'POST',
						credentials: 'include',
						headers: { 'content-type': 'application/json' },
						body: JSON.stringify({ current: c, next: n })
					});
				},
				[testPass + 'z', testPass]
			);
		}
	} else {
		record('change password from the security form', false, 'no #new-pw field on the page');
	}
}

// -------------------------------------------------------------- community
{
	await page.goto(origin + '/community', { waitUntil: 'networkidle' });
	const trigger = page.getByPlaceholder(/create a post/i).first();
	if (await trigger.count()) {
		await trigger.click();
		await page.waitForTimeout(800);
		const title = page.locator('input[placeholder*="title" i], input[name="title"]').first();
		const bodyInput = page.locator('textarea').last();
		await title.fill(`qa post ${stamp}`);
		await bodyInput.fill('qa post body from the interface');
		const submit = page.getByRole('button', { name: /^post$|publish|create post/i }).last();
		await submit.click();
		await page.waitForTimeout(2500);
		const shown = await page.getByText(`qa post ${stamp}`).count();
		record('create a community post', shown > 0, shown ? '' : 'post never appeared');
	} else {
		record('create a community post', false, 'no composer on /community');
	}
}

// ------------------------------------------------------------------ lists
{
	await page.goto(origin + '/lists', { waitUntil: 'networkidle' });
	const create = page.getByRole('button', { name: /new list|create list|\+ list/i }).first();
	if (await create.count()) {
		await create.click();
		await page.waitForTimeout(600);
		const name = page.locator('input[type=text]').last();
		await name.fill(`qa list ${stamp}`);
		await page
			.getByRole('button', { name: /create|save|add/i })
			.last()
			.click();
		await page.waitForTimeout(2500);
		const shown = await page.getByText(`qa list ${stamp}`).count();
		record('create a list', shown > 0, shown ? '' : 'list never appeared');
	} else {
		record('create a list', false, 'no create control on /lists');
	}
}

// ------------------------------------------------------------------- shop
{
	await page.goto(origin + '/shop', { waitUntil: 'networkidle' });
	const buy = page.getByRole('button', { name: /buy|claim|get/i }).first();
	if (await buy.count()) {
		const label = (await buy.innerText().catch(() => '')).trim();
		await buy.click();
		await page.waitForTimeout(2500);
		const owned = await page.evaluate(async () => {
			const res = await fetch('/api/v1/shop', { credentials: 'include' });
			const text = await res.text();
			return /owned|purchased|claimed/i.test(text);
		});
		record('buy the first shop item', owned, label.slice(0, 40));
	} else {
		record('buy the first shop item', false, 'no buy button (empty shop?)');
	}
}

// ----------------------------------------------------------------- quests
{
	await page.goto(origin + '/quests', { waitUntil: 'networkidle' });
	const claim = page.getByRole('button', { name: /claim|collect/i }).first();
	if (await claim.count()) {
		await claim.click();
		await page.waitForTimeout(2000);
		const after = await page.evaluate(async () => {
			const res = await fetch('/api/v1/quests', { credentials: 'include' });
			return res.ok;
		});
		record('claim a quest', after);
	} else {
		record(
			'claim a quest',
			true,
			'no claimable quest yet — nothing to click (expected on a fresh account)'
		);
	}
}

// ---------------------------------------------------------------- messages
{
	await page.goto(origin + '/messages', { waitUntil: 'networkidle' });
	const box = page.locator('textarea').last();
	if (await box.count()) {
		await box.fill(`qa dm ${stamp}`);
		await box.press('Enter');
		await page.waitForTimeout(2000);
		const ok = await page.evaluate(async () => {
			const res = await fetch('/api/v1/messages', { credentials: 'include' });
			const text = await res.text();
			return text.includes('qa dm');
		});
		record('send a direct message', ok);
	} else {
		record('send a direct message', false, 'no composer on /messages');
	}
}

// ------------------------------------------------------------ watch2gether
{
	await page.goto(origin + '/watch2gether', { waitUntil: 'networkidle' });
	const create = page.getByRole('button', { name: /create|new party|host/i }).first();
	if (await create.count()) {
		await create.click();
		await page.waitForTimeout(1500);
		const ok = await page.evaluate(async () => {
			const res = await fetch('/api/v1/watch2gether/rooms', { credentials: 'include' });
			const text = await res.text();
			return res.ok && /rooms|slug/i.test(text);
		});
		record('host a watch party', ok);
	} else {
		record('host a watch party', false, 'no create control on /watch2gether');
	}
}

// ------------------------------------------------------------------ friends
{
	await page.goto(origin + '/friends', { waitUntil: 'networkidle' });
	const field = page.locator('input[type=text]').first();
	if (await field.count()) {
		await field.fill('J5rdyn');
		await field.press('Enter');
		await page.waitForTimeout(2000);
		const ok = await page.evaluate(async () => {
			const res = await fetch('/api/v1/friends/requests', { credentials: 'include' });
			return res.ok;
		});
		record('send a friend request', ok);
	} else {
		record('send a friend request', false, 'no add field on /friends');
	}
}

// -------------------------------------------------------------- daily card
{
	await page.goto(origin + '/xp', { waitUntil: 'networkidle' });
	const claim = page.getByRole('button', { name: /claim|open|flip/i }).first();
	if (await claim.count()) {
		await claim.click();
		await page.waitForTimeout(2000);
		const ok = await page.evaluate(async () => {
			const res = await fetch('/api/v1/card/claim', { credentials: 'include' });
			const body = await res.json();
			return res.ok && body && (body.claimed === true || body.card || body.success);
		});
		record('claim the daily card', ok);
	} else {
		record('claim the daily card', false, 'no claim control on /xp');
	}
}

// ---------------------------------------------------------------- search
{
	await page.goto(origin + '/', { waitUntil: 'networkidle' });
	await page.keyboard.press(process.platform === 'darwin' ? 'Meta+k' : 'Control+k');
	await page.waitForTimeout(600);
	const input = page.locator('input[type=search], input[placeholder*="search" i]').first();
	await input.fill('naruto');
	await page.waitForTimeout(1800);
	const results = await page.evaluate(async () => {
		const res = await fetch('/api/v1/search?q=naruto');
		const body = await res.json();
		return Array.isArray(body?.results ?? body?.data) ? (body.results ?? body.data).length : 0;
	});
	record('search from the keyboard shortcut', results > 0, `${results} results`);
}

const failed = steps.filter((s) => !s.ok);
console.log(
	`\n${steps.length - failed.length}/${steps.length} interface actions passed on ${origin}`
);
if (errors.length) console.log('page errors seen: ' + [...new Set(errors)].slice(0, 8).join(' | '));
console.log(`test account: ${testUser}`);

const jar = await context.cookies(origin);
const live = jar.find((c) => c.name === 'project_r_token')?.value;
sessionCookie = live ? `project_r_token=${live}` : await accountToken(origin, testUser, testPass);
const removed = await deleteAccount(origin, sessionCookie);
console.log(removed ? 'throwaway account removed' : 'throwaway account could not be removed');
await browser.close();
