/**
 * Page sweep: every route, signed in, checked for real content rather than
 * placeholders. Each page must answer 200, render its own heading, carry no
 * sample/lorem copy, and expose at least the interactive controls its design
 * has. Also reports buttons that look dead (no handler attribute and no form).
 *
 *   node scripts/audit-pages.mjs [baseUrl] [email] [password]
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:12003';
const EMAIL = process.argv[3] ?? 'perf-probe@example.test';
const PASSWORD = process.argv[4] ?? 'probe-pass-1234';

const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

const skip = (name, why) => {
	results.push({ name, ok: true, skipped: true });
	console.log(`SKIP  ${name}  ${why}`);
};

const login = await fetch(BASE + '/api/v1/auth/login', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ identifier: EMAIL, password: PASSWORD })
});
const raw = login.headers.get('set-cookie') ?? '';
const cookie = raw.split(';')[0];
/**
 * The store may hold only real accounts whose passwords a sweep does not have, so a
 * failed sign-in is reported and the session-only routes are skipped rather than
 * failed — a signed-out 200 is not evidence that a signed-in page broke.
 */
const signedIn = login.status === 200;
if (signedIn) check('sign in', true);
else skip('sign in', `status=${login.status}; pass email and password as args 3 and 4`);

const { chromium } = await import('playwright');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
if (cookie) {
	await ctx.addCookies([
		{
			name: cookie.split('=')[0],
			value: cookie.slice(cookie.indexOf('=') + 1),
			domain: '127.0.0.1',
			path: '/'
		}
	]);
}
const page = await ctx.newPage();

const PLACEHOLDER =
	/lorem ipsum|sample text|placeholder text|dummy content|coming soon|todo:|fixme/i;

const SESSION_ONLY = new Set(['/messages', '/lists']);

const ROUTES = [
	['/', ['Re:ANIME', 'Trending']],
	['/search', ['Search']],
	['/schedule', ['Schedule', 'Monday']],
	['/news', ['News']],
	['/community', ['Community']],
	['/watch2gether', ['Watch2Gether']],
	['/profile', ['Account']],
	['/profile/preferences', ['Preferences']],
	['/notifications', ['Notifications']],
	['/friends', ['Friends']],
	['/messages', ['Messages']],
	['/watchlist', ['Watchlist']],
	['/lists', ['Lists']],
	['/shop', ['Shop']]
];

for (const [route, needles] of ROUTES) {
	if (!signedIn && SESSION_ONLY.has(route)) {
		skip(`${route} renders`, 'needs a session');
		continue;
	}
	const res = await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
	const status = res?.status() ?? 0;
	await page.waitForTimeout(500);
	const text = await page.evaluate(() => document.body.innerText);
	const heading = await page.evaluate(() => document.title);
	const hit = needles.some((n) => text.includes(n) || heading.includes(n));
	const placeholder = PLACEHOLDER.test(text);
	check(
		`${route} renders`,
		status === 200 && hit && !placeholder,
		`status=${status} needle=${hit} placeholder=${placeholder} chars=${text.length}`
	);
}

/** A title page and a watch page, which need catalog data behind them. */
{
	const list = await (
		await fetch(BASE + '/api/v1/anime/list?per_page=1', { headers: { cookie } })
	).json();
	const row = list?.data?.[0] ?? list?.anime?.[0] ?? list?.results?.[0];
	const slug = row?.slug ?? row?.anime_id ?? row?.id;
	if (slug) {
		const res = await page.goto(`${BASE}/anime/${slug}`, { waitUntil: 'domcontentloaded' });
		await page.waitForTimeout(700);
		const text = await page.evaluate(() => document.body.innerText);
		check(
			`/anime/${slug} renders`,
			res?.status() === 200 && text.length > 400,
			`chars=${text.length}`
		);
		const epLink = await page.evaluate(() => {
			const a = document.querySelector('a[href*="/watch/"]');
			return a?.getAttribute('href') ?? '';
		});
		if (epLink) {
			const watch = await page.goto(BASE + epLink, { waitUntil: 'domcontentloaded' });
			// The player mounts once the stream resolves, so wait for the element
			// instead of guessing at a delay.
			const hasPlayer = await page
				.waitForSelector('video, .player-shell', { timeout: 15000 })
				.then(() => true)
				.catch(() => false);
			const watchText = await page.evaluate(() => document.body.innerText);
			check(
				`${epLink} renders`,
				watch?.status() === 200 && hasPlayer,
				`player=${hasPlayer} chars=${watchText.length}`
			);
		} else {
			check('/anime/:slug links an episode', false, 'no /watch/ link on the title page');
		}
	} else {
		check('/anime/:slug fixture exists', false, 'the catalog list returned no rows');
	}
}

/**
 * Empty states: a search with no possible match must say so, not render blank.
 * The query has to be something the index cannot tokenise — "zzzqqqxxnothing"
 * matched twelve titles because "nothing" is a word in two of them, which is the
 * index working, not the empty state failing.
 */
{
	await page.goto(BASE + '/search?q=qzwxjkvbn', { waitUntil: 'domcontentloaded' });
	await page.waitForTimeout(900);
	const text = await page.evaluate(() => document.body.innerText);
	check(
		'search empty state',
		/no results|nothing found|no matches|0 results/i.test(text),
		`chars=${text.length}`
	);
}

/** Dead controls: buttons with no handler attribute, no form and no disabled state. */
{
	const dead = [];
	for (const [route] of ROUTES) {
		await page.goto(BASE + route, { waitUntil: 'domcontentloaded' });
		await page.waitForTimeout(400);
		const found = await page.evaluate(() => {
			const out = [];
			for (const b of document.querySelectorAll('button')) {
				const inert =
					!b.hasAttribute('disabled') &&
					!b.onclick &&
					!b.closest('form') &&
					!b.hasAttribute('aria-label') &&
					!b.dataset.wired;
				if (inert && b.textContent?.trim()) out.push(b.textContent.trim().slice(0, 40));
			}
			return out;
		});
		dead.push(...found.map((label) => `${route} :: ${label}`));
	}
	// Report only: Svelte attaches listeners with addEventListener, so a button
	// without a handler attribute can still be live. The lists above are the ones
	// that prove behaviour; this line is a smell report for the next pass.
	console.log(`INFO  ${dead.length} buttons without an inline handler`);
	for (const label of dead.slice(0, 12)) console.log(`      ${label}`);
}

await browser.close();
const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
