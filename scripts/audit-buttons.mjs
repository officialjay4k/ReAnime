/**
 * Click every button on a route and report what happened.
 *
 *   AUDIT_USER=you AUDIT_PASS=secret node scripts/audit-buttons.mjs /friends /settings
 *
 * A control that produces no request, no navigation and no DOM change is
 * flagged as DEAD. Destructive labels are skipped so a sweep can be run against
 * a real account without side effects.
 */
import { chromium } from 'playwright';

const BASE = process.env.AUDIT_BASE ?? 'http://localhost:12000';
const routes = process.argv.slice(2);
if (!routes.length) {
	console.error(
		'usage: AUDIT_USER=you AUDIT_PASS=secret node scripts/audit-buttons.mjs /route [...]'
	);
	process.exit(1);
}

const SKIP = /sign out|log out|delete|remove|leave|unfriend|block|report|purchase|buy|claim|clear/i;

const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1200 } });

if (process.env.AUDIT_USER) {
	const page = await context.newPage();
	await page.goto(BASE, { waitUntil: 'domcontentloaded' });
	const status = await page.evaluate(
		async ([identifier, password]) =>
			(
				await fetch('/api/v1/auth/login', {
					method: 'POST',
					headers: { 'content-type': 'application/json' },
					body: JSON.stringify({ identifier, password })
				})
			).status,
		[process.env.AUDIT_USER, process.env.AUDIT_PASS ?? '']
	);
	console.log(`login ${status}`);
	await page.close();
}

for (const route of routes) {
	const page = await context.newPage();
	await page.goto(BASE + route, { waitUntil: 'networkidle' });
	const buttons = await page.$$eval('button', (els) =>
		els.map((el, index) => ({
			index,
			label: (el.getAttribute('aria-label') || el.textContent || '')
				.trim()
				.replace(/\s+/g, ' ')
				.slice(0, 48),
			disabled: el.disabled
		}))
	);
	console.log(`\n== ${route} (${buttons.length} buttons)`);

	for (const { index, label, disabled, visible } of buttons) {
		if (disabled || !visible || !label || SKIP.test(label)) continue;
		const probe = await context.newPage();
		await probe.goto(BASE + route, { waitUntil: 'networkidle' });
		await probe.waitForTimeout(300);

		let request = '';
		let navigated = false;
		probe.on('request', (r) => {
			if (r.method() !== 'GET' || r.url().includes('/api/'))
				request = `${r.method()} ${r.url().replace(BASE, '')}`;
		});
		probe.on('framenavigated', (f) => {
			if (f === probe.mainFrame()) navigated = true;
		});

		const snapshot = () =>
			probe.evaluate(() => document.body.innerText.length + document.body.innerHTML.length);
		const before = await snapshot();
		await probe
			.locator('button')
			.nth(index)
			.click({ timeout: 2000 })
			.catch(() => {});
		await probe.waitForTimeout(900);
		const after = await snapshot();

		const marks = [
			request && `NET ${request}`,
			navigated && 'NAV',
			before !== after && 'DOM'
		].filter(Boolean);
		console.log(
			`  ${JSON.stringify(label).padEnd(50)} ${marks.length ? marks.join(' | ') : 'DEAD'}`
		);
		await probe.close();
	}
	await page.close();
}

await browser.close();
