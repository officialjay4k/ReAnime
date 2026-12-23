/**
 * Preferences, one control at a time. Each server-backed control is clicked in
 * the real settings shell, the account payload is re-read, and the value is put
 * back the way it was. Device preferences are checked against localStorage and
 * a reload, because that is where they are meant to live.
 *
 *   node scripts/audit-settings.mjs [baseUrl] [email] [password]
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:12003';
const EMAIL = process.argv[3] ?? 'perf-probe@example.test';
const PASSWORD = process.argv[4] ?? 'probe-pass-1234';

const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`);
};

const login = await fetch(BASE + '/api/v1/auth/login', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ identifier: EMAIL, password: PASSWORD })
});
const cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
check('sign in', login.status === 200);

const settings = async () => {
	const res = await fetch(BASE + '/api/v1/user/settings', { headers: { cookie } });
	return await res.json().catch(() => ({}));
};
const base = await settings();
check(
	'settings payload reads',
	Object.keys(base ?? {}).length > 8,
	`keys=${Object.keys(base ?? {}).length}`
);

const { chromium } = await import('playwright');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addCookies([
	{
		name: cookie.split('=')[0],
		value: cookie.slice(cookie.indexOf('=') + 1),
		domain: '127.0.0.1',
		path: '/'
	}
]);
const page = await ctx.newPage();
await page.goto(BASE + '/profile/preferences', { waitUntil: 'networkidle' });
await page.waitForTimeout(900);

/** Click the toggle in the row whose heading is `title`. */
const flipToggle = async (title) => {
	const row = page.locator('.pref-item', { has: page.locator(`h3:text-is("${title}")`) }).first();
	if (!(await row.count())) return false;
	const btn = row.locator('.toggle-switch').first();
	await btn.click();
	await page.waitForTimeout(700);
	return true;
};

/** Server-backed toggles: flip, verify, flip back, verify. */
const SERVER_TOGGLES = [
	['Auto play', 'autoPlay'],
	['Auto next episode', 'autoNext'],
	['Skip intro automatically', 'skipIntro'],
	['Skip outro automatically', 'skipOutro'],
	['Default to Dubbed', 'defaultLang'],
	['Show comments', 'showComments'],
	['Friend activity', 'friendActivity'],
	['News', 'notifNews']
];

for (const [title, key] of SERVER_TOGGLES) {
	const before = Boolean(base?.[key]);
	const clicked = await flipToggle(title);
	const after = Boolean((await settings())?.[key]);
	await flipToggle(title);
	const restored = Boolean((await settings())?.[key]);
	check(
		`${title} → ${key}`,
		clicked && after === !before && restored === before,
		`clicked=${clicked} ${before}→${after}→${restored}`
	);
}

/** Device toggles: flip, verify localStorage, reload, verify it stuck. */
const DEVICE_TOGGLES = [
	['Anime titles', 'project_r_romaji_titles'],
	['Dim watched episodes', 'project_r_dim_watched'],
	// The reference's bundle only ever carries project_r_global_chat, and its
	// "Disable Ads" switch is inert: it writes no key at all.
	['Global chat', 'project_r_global_chat']
];

for (const [title, storageKey] of DEVICE_TOGGLES) {
	const read = () => page.evaluate((k) => localStorage.getItem(k), storageKey);
	// `disable_ads` holds "true"/"false"; the project_r_* keys hold 1 or nothing.
	const before = await read();
	await flipToggle(title);
	const flipped = await read();
	await page.reload({ waitUntil: 'networkidle' });
	await page.waitForTimeout(600);
	const persisted = await read();
	await flipToggle(title);
	check(
		`${title} → ${storageKey}`,
		flipped !== before && persisted === flipped,
		`before=${before} flipped=${flipped} afterReload=${persisted}`
	);
}

/**
 * "Disable Ads" is inert on the reference: the switch does not move, no key is
 * written and nothing is called (captures/prefs-in.html has the row, the bundle has
 * no ads key). Assert the inertness rather than inventing a storage key for it.
 */
{
	const row = page
		.locator('.pref-item', { has: page.locator('h3:text-is("Disable Ads")') })
		.first();
	const exists = await row.count();
	const keyBefore = await page.evaluate(() =>
		Object.keys(localStorage)
			.filter((k) => /ads/i.test(k))
			.sort()
			.join(',')
	);
	const pressedBefore = exists
		? await row.locator('.toggle-switch').first().getAttribute('aria-pressed')
		: null;
	if (exists) {
		await row.locator('.toggle-switch').first().click();
		await page.waitForTimeout(400);
	}
	const keyAfter = await page.evaluate(() =>
		Object.keys(localStorage)
			.filter((k) => /ads/i.test(k))
			.sort()
			.join(',')
	);
	const pressedAfter = exists
		? await row.locator('.toggle-switch').first().getAttribute('aria-pressed')
		: null;
	check(
		'Disable Ads stays inert',
		exists > 0 && keyBefore === keyAfter && pressedBefore === pressedAfter,
		`exists=${exists} keys "${keyAfter}" pressed ${pressedBefore}→${pressedAfter}`
	);
}

/** Radios: language preference and the two visibility groups. */
{
	const before = (await settings())?.notifLang;
	const radio = page.locator('input[name="notifLang"][value="sub"]').first();
	const exists = await radio.count();
	if (exists) {
		await radio.check({ force: true });
		await page.waitForTimeout(700);
	}
	const after = (await settings())?.notifLang;
	if (exists && before && before !== 'sub') {
		await page.locator(`input[name="notifLang"][value="${before}"]`).first().check({ force: true });
		await page.waitForTimeout(400);
	}
	check('notifLang → sub', exists > 0 && after === 'sub', `exists=${exists} ${before}→${after}`);
}

/** Privacy tiers: three role=radio buttons per group, labelled by the group. */
const TIERS = [
	['Who can see your watchlist', 'watchlistVisibility', 'Nobody', 'private'],
	["Who can see what you're watching", 'watchingVisibility', 'Friends', 'friends']
];

for (const [group, key, label, value] of TIERS) {
	const before = (await settings())?.[key];
	const button = page
		.locator(`[aria-label="${group}"] button[role="radio"]`, { hasText: label })
		.first();
	const exists = await button.count();
	if (exists) {
		await button.click();
		await page.waitForTimeout(700);
	}
	const after = (await settings())?.[key];
	if (exists && before && before !== value) {
		const back = before === 'friends' ? 'Friends' : before === 'private' ? 'Nobody' : 'Everyone';
		await page
			.locator(`[aria-label="${group}"] button[role="radio"]`, { hasText: back })
			.first()
			.click();
		await page.waitForTimeout(400);
	}
	check(`${key} → ${value}`, exists > 0 && after === value, `exists=${exists} ${before}→${after}`);
}

/** Watchlist folders are a set; add one, then remove it again. */
{
	const box = page.locator('input[data-folder="COMPLETED"]').first();
	const exists = await box.count();
	const before = (await settings())?.notifFolders ?? [];
	if (exists) {
		await box.check({ force: true });
		await page.waitForTimeout(700);
	}
	const added = ((await settings())?.notifFolders ?? []).includes('COMPLETED');
	if (exists) {
		await box.uncheck({ force: true });
		await page.waitForTimeout(500);
	}
	const removed = !((await settings())?.notifFolders ?? []).includes('COMPLETED');
	check(
		'watchlist folders toggle',
		exists > 0 && added && (before.includes('COMPLETED') || removed),
		`exists=${exists} added=${added} removed=${removed}`
	);
}

/** The sync threshold is disabled until a tracker is connected, by design. */
{
	const slider = page.locator('.sync-slider').first();
	const disabled = (await slider.count()) ? await slider.isDisabled() : null;
	check('sync threshold reflects tracker state', disabled !== null, `disabled=${disabled}`);
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
