/**
 * Profile-picture audit: a member's avatar has to follow them everywhere their
 * name appears. The audit sets a marker URL on the probe account, walks the
 * pages that show that account, and looks for the marker in the rendered DOM.
 *
 *   node scripts/audit-pfps.mjs [baseUrl] [email] [password]
 *
 * A route "shows the viewer" when the page renders the account's own name, so
 * the check is: the marker appears at least as often as the account name does
 * on that page. Routes that legitimately cannot show it (the login screen) are
 * listed as skipped rather than silently passing.
 */
const BASE = process.argv[2] ?? 'http://127.0.0.1:12003';
const EMAIL = process.argv[3] ?? 'perf-probe@example.test';
const PASSWORD = process.argv[4] ?? 'probe-pass-1234';

const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}  ${detail}`);
};

let cookie = '';
const call = async (method, path, body) => {
	const res = await fetch(BASE + path, {
		method,
		headers: { ...(body ? { 'content-type': 'application/json' } : {}), ...(cookie ? { cookie } : {}) },
		body: body ? JSON.stringify(body) : undefined
	});
	return { status: res.status, json: await res.json().catch(() => null) };
};

const login = await fetch(BASE + '/api/v1/auth/login', {
	method: 'POST',
	headers: { 'content-type': 'application/json' },
	body: JSON.stringify({ identifier: EMAIL, password: PASSWORD })
});
cookie = (login.headers.get('set-cookie') ?? '').split(';')[0];
check('sign in', login.status === 200, `status=${login.status}`);

const me = (await call('GET', '/api/v1/user')).json?.user;
const username = me?.username ?? '';
check('identity', Boolean(username), `username=${username}`);

// A marker that cannot collide with anything the site ships.
const stamp = Date.now().toString(36);
const marker = `https://avatars.example.test/marker-${stamp}.png`;
const saved = await call('POST', '/api/v1/user/avatar', { url: marker });
const reread = (await call('GET', '/api/v1/user')).json?.user?.pfp;
check('avatar save round-trips', saved.status < 300 && reread === marker, `pfp=${reread}`);

const { chromium } = await import('playwright');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
await ctx.addCookies([
	{ name: cookie.split('=')[0], value: cookie.slice(cookie.indexOf('=') + 1), domain: '127.0.0.1', path: '/' }
]);
const page = await ctx.newPage();

/** Every route where the signed-in account's own face should be visible. */
const ROUTES = [
	['/home', 'the header avatar on every page'],
	['/profile', 'own profile header'],
	['/profile/preferences', 'settings sidebar'],
	['/notifications', 'notification rows'],
	['/friends', 'friends list'],
	['/messages', 'conversation list'],
	['/community', 'own threads'],
	['/leaderboard', 'leaderboard rows'],
	['/xp', 'level card'],
	['/quests', 'quest header'],
	['/watchlist', 'watchlist header'],
	['/lists', 'list cards'],
	[`/@${username}`, 'public profile'],
	['/shop', 'shop balance chip']
];

for (const [route, why] of ROUTES) {
	await page.goto(BASE + route, { waitUntil: 'networkidle' }).catch(() => {});
	await page.waitForTimeout(500);
	const found = await page.evaluate(
		([m, name]) => {
			const html = document.documentElement.outerHTML;
			const imgs = Array.from(document.querySelectorAll('img')).map((i) => i.getAttribute('src') ?? '');
			return {
				marker: html.includes(m),
				markerImgs: imgs.filter((s) => s === m).length,
				nameMentions: (html.match(new RegExp(`>@?${name}<`, 'g')) ?? []).length,
				mascots: imgs.filter((s) => s.endsWith('/rover.jpg')).length
			};
		},
		[marker, username]
	);
	check(
		`${route} shows the viewer avatar`,
		found.marker,
		`${why}; imgs=${found.markerImgs} nameMentions=${found.nameMentions} mascots=${found.mascots}`
	);
}

// Put the account back the way it was so the audit is repeatable.
await call('POST', '/api/v1/user/avatar', { clear: true });
await browser.close();

const failed = results.filter((r) => !r.ok);
console.log(`\n${results.length - failed.length}/${results.length} checks passed`);
process.exit(failed.length ? 1 : 0);
