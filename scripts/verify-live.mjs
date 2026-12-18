// Hydration smoke test: loads each route in a real browser and fails if the page
// threw during hydration (Svelte wipes the server-rendered DOM and the visitor
// gets a blank screen) or rendered almost no text.
//
//   node scripts/verify-live.mjs https://ch.4kun.top / /home /search
//   node scripts/verify-live.mjs http://localhost:12001        # built server
//
// Routes default to a spread of the site so a bare invocation still means
// something.

import { chromium } from 'playwright';

const [base, ...rest] = process.argv.slice(2);
if (!base) {
	console.error('usage: node scripts/verify-live.mjs <base-url> [route...]');
	process.exit(2);
}

const routes = rest.length
	? rest
	: [
			'/',
			'/home',
			'/search',
			'/schedule',
			'/news',
			'/community',
			'/leaderboard',
			'/shop',
			'/guides',
			'/anime/attack-on-titan-p9y2p9',
			'/watch/attack-on-titan-p9y2p9'
		];

const browser = await chromium.launch();
const page = await browser.newPage();
let failed = 0;

for (const route of routes) {
	const errors = [];
	const onError = (e) => errors.push(e.message.split('\n')[0]);
	page.on('pageerror', onError);

	const response = await page
		.goto(base.replace(/\/$/, '') + route, { waitUntil: 'networkidle', timeout: 45000 })
		.catch(() => null);
	await page.waitForTimeout(500);

	const { text, nodes } = await page.evaluate(() => ({
		text: document.body.innerText.replace(/\s+/g, ' ').trim().length,
		nodes: document.querySelectorAll('*').length
	}));
	page.off('pageerror', onError);

	const status = response?.status() ?? 0;
	const blank = status === 200 && text < 40;
	const bad = errors.length > 0 || blank;
	if (bad) failed += 1;
	console.log(
		`${bad ? 'FAIL' : 'ok  '} ${status} ${String(text).padStart(6)}ch ${String(nodes).padStart(5)}n ${route}` +
			(errors.length ? ` — ${errors[0]}` : '') +
			(blank ? ' — blank body' : '')
	);
}

await browser.close();
console.log(`\n${routes.length - failed}/${routes.length} routes healthy`);
process.exit(failed ? 1 : 0);
