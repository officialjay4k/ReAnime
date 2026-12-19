/**
 * Walks a deployment the way a signed-in member does and reports what breaks.
 *
 *   QA_USER=... QA_PASS=... node scripts/qa-live.mjs [origin]
 *
 * For every route it records the document status, console errors, page errors,
 * requests that failed or returned >=400, and how much text actually rendered.
 * Credentials come from the environment and are never written to the report.
 */
import { mkdirSync, writeFileSync } from 'node:fs';

import { chromium } from 'playwright';

const origin = (process.argv[2] ?? process.env.QA_ORIGIN ?? 'https://ch.4kun.top').replace(/\/$/, '');
const user = process.env.QA_USER ?? '';
const pass = process.env.QA_PASS ?? '';
const shotDir = process.env.QA_SCREENSHOTS ?? '.tmp/qa';

const routes = [
	'/home',
	'/search',
	'/search?q=naruto',
	'/anime/attack-on-titan-p9y2p9',
	'/anime/this-title-does-not-exist',
	'/watch/attack-on-titan-p9y2p9',
	'/schedule',
	'/news',
	'/community',
	'/watch2gether',
	'/profile',
	'/profile/security',
	'/profile/preferences',
	'/profile/sync',
	'/admin',
	'/shop',
	'/quests',
	'/xp',
	'/notifications',
	'/friends',
	'/messages',
	'/parties',
	'/lists',
	'/watchlist',
	'/continue-watching',
	'/leaderboard',
	'/requests',
	'/random',
	'/guides',
	'/guidelines',
	'/support',
	'/status',
	'/privacy',
	'/terms',
	'/contact',
	'/' + (user ? '@' + user : '@nobody'),
	'/login',
	'/register'
];

const viewports = [
	{ name: 'desktop', width: 1440, height: 900 },
	{ name: 'mobile', width: 390, height: 844 }
];

mkdirSync(shotDir, { recursive: true });

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await context.newPage();

let signedIn = false;
if (user && pass) {
	const res = await page.request.post(origin + '/api/v1/auth/login', {
		data: { identifier: user, password: pass }
	});
	signedIn = res.ok();
	console.log(signedIn ? `signed in as ${user}` : `sign-in failed: ${res.status()} ${await res.text()}`);
}

const findings = [];

for (const viewport of viewports) {
	await page.setViewportSize({ width: viewport.width, height: viewport.height });
	for (const route of routes) {
		const consoleErrors = [];
		const pageErrors = [];
		const badRequests = [];
		const onConsole = (msg) => {
			if (msg.type() === 'error') consoleErrors.push(msg.text().slice(0, 200));
		};
		const onPageError = (err) => pageErrors.push(String(err.message).slice(0, 200));
		const onResponse = (res) => {
			const status = res.status();
			const url = res.url();
			if (status >= 400 && !url.includes('favicon')) badRequests.push(`${status} ${url.replace(origin, '')}`);
		};
		page.on('console', onConsole);
		page.on('pageerror', onPageError);
		page.on('response', onResponse);

		let status = 0;
		let text = '';
		try {
			const res = await page.goto(origin + route, { waitUntil: 'networkidle', timeout: 30000 });
			status = res?.status() ?? 0;
			text = (await page.locator('body').innerText({ timeout: 5000 })).replace(/\s+/g, ' ').trim();
		} catch (error) {
			pageErrors.push('navigation: ' + String(error.message).slice(0, 160));
		}

		page.off('console', onConsole);
		page.off('pageerror', onPageError);
		page.off('response', onResponse);

		const slug = route.replace(/[/?=&]/g, '_').replace(/^_/, '') || 'root';
		await page.screenshot({ path: `${shotDir}/${viewport.name}-${slug}.png`, fullPage: false }).catch(() => {});

		findings.push({
			route,
			viewport: viewport.name,
			status,
			textLength: text.length,
			sample: text.slice(0, 90),
			consoleErrors,
			pageErrors,
			badRequests: [...new Set(badRequests)].slice(0, 6)
		});
		console.log(
			`${viewport.name.padEnd(7)} ${String(status).padEnd(3)} ${String(text.length).padEnd(6)} ${route}${pageErrors.length ? '  ! ' + pageErrors[0] : ''}`
		);
	}
}

await browser.close();

const broken = findings.filter(
	(f) => f.status >= 400 || f.pageErrors.length > 0 || f.textLength < 120 || f.consoleErrors.length > 0
);

const lines = [
	'# Live QA pass',
	'',
	`Origin: ${origin}  |  signed in: ${signedIn ? 'yes' : 'no'}  |  ${routes.length} routes x ${viewports.length} viewports`,
	'',
	'| viewport | route | status | text | page errors | console errors | failed requests |',
	'| --- | --- | --- | --- | --- | --- | --- |'
];
for (const f of findings) {
	lines.push(
		`| ${f.viewport} | \`${f.route}\` | ${f.status} | ${f.textLength} | ${f.pageErrors.length} | ${f.consoleErrors.length} | ${f.badRequests.length} |`
	);
}
lines.push('', '## Problems', '');
if (!broken.length) lines.push('Nothing tripped the checks.');
for (const f of broken) {
	lines.push(`### ${f.viewport} ${f.route} (status ${f.status}, ${f.textLength} chars)`);
	if (f.sample) lines.push(`- renders: ${f.sample}`);
	for (const e of f.pageErrors) lines.push(`- page error: ${e}`);
	for (const e of f.consoleErrors) lines.push(`- console: ${e}`);
	for (const r of f.badRequests) lines.push(`- request: ${r}`);
	lines.push('');
}

writeFileSync('.tmp/qa-report.md', lines.join('\n'));
console.log(`\n${broken.length} route/viewport combinations need a look; report at .tmp/qa-report.md`);
