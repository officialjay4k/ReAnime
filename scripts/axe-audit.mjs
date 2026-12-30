import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';

const B = process.env.AUDIT_BASE ?? 'http://127.0.0.1:12003';
// Signed-in coverage needs an account; without one the run still audits every
// public route and says so.
let cookie = null;
try {
	const login = await fetch(B + '/api/v1/auth/login', {
		method: 'POST',
		headers: { 'content-type': 'application/json' },
		body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
	});
	if (login.ok) {
		const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
		if (name && value) cookie = { name, value };
	}
} catch {
	cookie = null;
}
console.log(cookie ? 'signed in as perf-probe' : 'no audit account: public routes only');

const browser = await chromium.launch();
const routes = [
	'/',
	'/home',
	'/search?q=naruto',
	'/anime/naruto-bjfend',
	'/community',
	'/shop',
	'/profile',
	'/profile/preferences',
	'/schedule',
	'/news',
	'/xp',
	'/watch/naruto-bjfend',
	'/notifications',
	'/messages',
	'/friends',
	'/watchlist',
	'/lists',
	'/watch2gether',
	'/leaderboard',
	'/quests',
	'/continue-watching',
	'/login',
	'/register',
	'/guides',
	'/guides/level-system',
	'/requests'
];

for (const width of [1440, 390]) {
	// A 390px window on a laptop is a narrow desktop, not a phone: `pointer: coarse`
	// styles (bigger star hit zones, no hover states) only apply when the context
	// actually has a touch pointer, so emulate one.
	const ctx = await browser.newContext({
		viewport: { width, height: width === 390 ? 844 : 900 },
		hasTouch: width === 390,
		isMobile: width === 390
	});
	// The chat stream never closes, and a browser only holds six connections per host:
	// after a few routes a navigation waits for a socket that will not free. Aborting it
	// changes nothing about the DOM these audits measure.
	await ctx.route('**/api/v1/chat/**', (route) => route.abort());
	if (cookie)
		await ctx.addCookies([
			{ name: cookie.name, value: cookie.value, domain: '127.0.0.1', path: '/' }
		]);
	const page = await ctx.newPage();
	console.log(`\n=== ${width}px`);

	const totals = {};
	for (const r of routes) {
		// A page that never settles must not stall the whole sweep: 25s, then audit
		// whatever did render and say so.
		await page
			.goto(B + r, { waitUntil: 'domcontentloaded', timeout: 25000 })
			.catch((e) => console.log(r, 'goto:', String(e.message).split('\n')[0].slice(0, 60)));
		await page.waitForTimeout(1500);
		// Entrance animations fade text in from `opacity: 0`, and axe samples whatever
		// opacity the element happens to have: a heading at 30% through its fade reads
		// as 2:1 contrast. Judge the settled page, which is what a reader sees.
		// `animation: none` drops the entrance fades (they animate from opacity 0), so the
		// settled page is what gets judged. Forcing `opacity: 1` on every node as well used
		// to reveal deliberately transparent decoration, which then read as undersized
		// targets; the fades are animations, so removing them is enough.
		await page.addStyleTag({
			content: '*, *::before, *::after { animation: none !important; transition: none !important; }'
		});
		await page.waitForTimeout(150);
		let res;
		try {
			res = await new AxeBuilder({ page })
				.withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa', 'wcag22aa'])
				.analyze();
		} catch (e) {
			console.log(r, 'axe failed', e.message);
			continue;
		}
		const crit = res.violations.filter((v) => v.impact === 'critical');
		const ser = res.violations.filter((v) => v.impact === 'serious');
		for (const v of res.violations) {
			totals[v.id] = totals[v.id] || { impact: v.impact, nodes: 0, pages: new Set(), samples: [] };
			totals[v.id].nodes += v.nodes.length;
			totals[v.id].pages.add(r);
			// A rule name alone cannot be fixed; keep the first few selectors and snippets.
			for (const node of v.nodes.slice(0, 3)) {
				if (totals[v.id].samples.length < 6) {
					totals[v.id].samples.push({
						page: r,
						target: node.target.join(' '),
						html: (node.html || '').slice(0, 120),
						message: node.failureSummary?.split('\n')[0] ?? ''
					});
				}
			}
		}
		console.log(
			String(r).padEnd(28),
			'critical',
			crit.length,
			'serious',
			ser.length,
			'all',
			res.violations.length
		);
	}
	console.log('--- rule totals');
	for (const [id, t] of Object.entries(totals)
		.sort((a, b) => b[1].nodes - a[1].nodes)
		.slice(0, 15)) {
		console.log(
			String(id).padEnd(34),
			t.impact,
			String(t.nodes).padStart(4),
			'nodes on',
			t.pages.size,
			'pages'
		);
		for (const sample of t.samples ?? []) {
			console.log('   ', sample.page, '|', sample.target);
			console.log('      ', sample.message);
			console.log('      ', sample.html.replace(/\s+/g, ' '));
		}
	}

	await ctx.close();
}

await browser.close();
