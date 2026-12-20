/**
 * Smoke test the same routes in Chromium, Firefox and WebKit.
 *
 *   node scripts/cross-browser.mjs [baseUrl]
 *
 * A page counts as painted when it answers 200 and the body has text; console
 * errors and page errors are reported next to the route so a blank-but-200 page
 * cannot pass. The probe account is created on a fresh store (CI runs one) and
 * removed again at the end, because a repeated sweep once grew the member table.
 */
import { createHash } from 'node:crypto';
import { chromium, firefox, webkit } from 'playwright';

const B = process.env.AUDIT_BASE ?? process.argv[2] ?? 'http://127.0.0.1:12003';
const EMAIL = 'perf-probe@example.test';
const PASSWORD = 'probe-pass-1234';
const USERNAME = 'perfprobe';
const routes = [
	'/',
	'/home',
	'/search?q=naruto',
	'/anime/naruto-bjfend',
	'/community',
	'/shop',
	'/xp'
];

const cookieOf = (res) => {
	const jar = res.headers.getSetCookie?.()?.find((c) => c.startsWith('project_r_token='));
	const raw = jar ?? res.headers.get('set-cookie') ?? '';
	const [pair] = raw.split(';');
	const idx = pair.indexOf('=');
	return idx > 0 ? { name: pair.slice(0, idx), value: pair.slice(idx + 1) } : null;
};

async function solveHuman() {
	const { challenge } = await fetch(B + '/api/v1/auth/human').then((r) => r.json());
	if (!challenge) return null;
	for (let nonce = 0; nonce < 5_000_000; nonce++) {
		if (!createHash('sha256').update(`${challenge}:${nonce}`).digest('hex').startsWith('000'))
			continue;
		const res = await fetch(B + '/api/v1/auth/human', {
			method: 'POST',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ challenge, nonce: String(nonce) })
		});
		const json = await res.json().catch(() => null);
		return json?.token ? { challenge, token: json.token } : null;
	}
	return null;
}

async function signIn() {
	const login = await fetch(B + '/api/v1/auth/login', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identifier: EMAIL, password: PASSWORD })
	});
	if (login.status === 200) return { cookie: cookieOf(login), created: false };
	const human = await solveHuman();
	const signup = await fetch(B + '/api/v1/auth/signup', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ username: USERNAME, email: EMAIL, password: PASSWORD, human })
	});
	if (signup.status !== 200) {
		console.log(
			`could not sign in (login ${login.status}, signup ${signup.status}); routes run signed out`
		);
		return null;
	}
	return { cookie: cookieOf(signup), created: true };
}

const auth = await signIn();
const jar = auth?.cookie;

for (const [label, engine] of [
	['chromium', chromium],
	['firefox', firefox],
	['webkit', webkit]
]) {
	let browser;
	try {
		browser = await engine.launch();
	} catch (e) {
		console.log(`${label} unavailable: ${e.message.split('\n')[0].slice(0, 90)}`);
		continue;
	}
	const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
	if (jar?.name) await ctx.addCookies([{ ...jar, domain: '127.0.0.1', path: '/' }]);
	const page = await ctx.newPage();
	const problems = [];
	page.on('pageerror', (e) => problems.push(`pageerror: ${e.message.slice(0, 80)}`));
	page.on('console', (m) => {
		if (m.type() === 'error') problems.push(`console: ${m.text().slice(0, 80)}`);
	});
	const rows = [];
	for (const r of routes) {
		problems.length = 0;
		// A page that polls chat never reaches networkidle, so the wait is a fixed
		// settle after load rather than a network condition that cannot be met.
		const resp = await page
			.goto(B + r, { waitUntil: 'domcontentloaded', timeout: 30_000 })
			.catch((e) => ({ status: () => `ERR ${e.message.slice(0, 40)}` }));
		await page.waitForTimeout(1800);
		const status = typeof resp.status === 'function' ? resp.status() : resp.status;
		// Text length is engine-dependent here: cards use `content-visibility: auto`, and
		// Firefox leaves skipped offscreen subtrees out of innerText while Chromium
		// includes them. The DOM node count is the measure both engines agree on.
		const painted = await page
			.evaluate(() => ({
				nodes: document.querySelectorAll('main *').length,
				chars: document.body.innerText.trim().length
			}))
			.catch(() => ({ nodes: 0, chars: 0 }));
		const uniq = [...new Set(problems)].slice(0, 2).join('; ');
		rows.push(`${r} ${status} ${painted.nodes}n/${painted.chars}ch${uniq ? ` [${uniq}]` : ''}`);
	}
	console.log(`\n${label}:`);
	for (const row of rows) console.log('  ', row);
	await browser.close();
}

// Only an account this run created is removed, and only when the store is not the
// throwaway one: there the probe account is the fixture the next run logs into.
const store = await fetch(B + '/api/v1/health?fresh=1')
	.then((r) => r.json())
	.catch(() => null);
if (auth?.created && jar?.name && store?.database !== 'json') {
	await fetch(B + '/api/v1/test/account-delete', {
		method: 'POST',
		headers: { cookie: `${jar.name}=${jar.value}` }
	}).catch(() => null);
}
