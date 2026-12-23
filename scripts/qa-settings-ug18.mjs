import { chromium } from 'playwright';
const BASE = process.argv[2] ?? 'http://127.0.0.1:3211';
const browser = await chromium.launch();
const report = [];
const check = (name, ok, detail = '') => {
	report.push({ name, ok, detail });
	console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`);
};
for (const [label, width] of [
	['desktop', 1440],
	['mobile', 390]
]) {
	const page = await browser.newPage({ viewport: { width, height: 900 } });
	const errors = [];
	page.on('pageerror', (e) => errors.push(String(e)));
	await page.goto(BASE + '/settings', { waitUntil: 'networkidle' });
	await page.waitForSelector('.settings-main', { timeout: 15000 });
	await page.waitForTimeout(900);
	const state = await page.evaluate(() => {
		const pane = document.querySelector('.settings-main');
		const locked = [...document.querySelectorAll('.settings-main .blur-content')];
		const controlish = [...pane.querySelectorAll('button, input, select, textarea')];
		return {
			lockedCount: locked.length,
			lockedLabels: locked.map((n) =>
				(n.querySelector('h3, .pref-group-title')?.textContent ?? n.tagName).trim().slice(0, 32)
			),
			scopes: [...new Set(locked.map((n) => n.dataset.lockScope ?? 'untagged'))].sort(),
			lockedControls: locked.reduce(
				(n, node) => n + node.querySelectorAll('button, input, select, textarea').length,
				0
			),
			paneBlurred:
				pane.classList.contains('blur-content') || getComputedStyle(pane).filter !== 'none',
			paneInert: pane.hasAttribute('inert'),
			controls: controlish.length,
			sectionBlocks: [...document.querySelectorAll('.settings-main [id^="section-"]')].map(
				(n) => n.id
			),
			navItems: [...document.querySelectorAll('.sidebar-nav-item')].filter(
				(n) => getComputedStyle(n).display !== 'none'
			).length,
			scrollable: (() => {
				const s = getComputedStyle(pane);
				return {
					overflowY: s.overflowY,
					scrollTop: pane.scrollTop,
					scrollHeight: pane.scrollHeight,
					clientHeight: pane.clientHeight
				};
			})()
		};
	});
	check(`${label} pane is not blurred as a whole`, !state.paneBlurred);
	check(`${label} pane is not inert`, !state.paneInert);
	check(
		`${label} exactly four scopes are locked`,
		state.scopes.length === 4 && !state.scopes.includes('untagged'),
		`${state.scopes.length} scopes / ${state.lockedCount} nodes / ${state.lockedControls} controls: ${state.scopes.join(',')}`
	);
	check(
		`${label} no unrelated rows are locked`,
		state.lockedControls > 0 && state.lockedControls < state.controls,
		`${state.lockedControls} of ${state.controls} controls`
	);
	const spy = await page.evaluate(async () => {
		const pane = document.querySelector('.settings-main');
		const activeBefore =
			document.querySelector('.sidebar-nav-item.active')?.textContent?.trim() ?? '-';
		const ids = [...document.querySelectorAll('.settings-main [id^="section-"]')].map((n) => n.id);
		if (ids.length < 2) return { skipped: true, activeBefore, ids };
		const block = document.getElementById(ids[ids.length - 1]);
		// The column is the scroll container on desktop; below 1024 it is as tall as its
		// content and the page scrolls, so the spy has to be driven from the window there.
		const columnScrolls = pane.scrollHeight > pane.clientHeight + 4;
		let moved;
		if (columnScrolls) {
			pane.scrollTop = Math.max(0, block.offsetTop - pane.offsetTop - 8);
			pane.dispatchEvent(new Event('scroll'));
			moved = pane.scrollTop;
		} else {
			window.scrollTo({
				top: block.getBoundingClientRect().top + window.scrollY - 20,
				behavior: 'instant'
			});
			window.dispatchEvent(new Event('scroll'));
			moved = Math.round(window.scrollY);
		}
		await new Promise((r) => setTimeout(r, 600));
		return {
			activeBefore,
			activeAfter: document.querySelector('.sidebar-nav-item.active')?.textContent?.trim() ?? '-',
			ids,
			moved,
			columnScrolls
		};
	});
	if (spy.skipped)
		check(`${label} scrollspy sections present`, false, 'fewer than two #section-* blocks');
	else {
		check(
			`${label} scrollspy follows the scroll container`,
			spy.activeAfter !== spy.activeBefore &&
				spy.activeAfter.toLowerCase() === spy.ids[spy.ids.length - 1].replace('section-', ''),
			`${spy.activeBefore} -> ${spy.activeAfter} (${spy.columnScrolls ? 'column' : 'window'} scroll ${spy.moved})`
		);
	}
	check(`${label} no page errors`, errors.length === 0, errors.slice(0, 2).join(' | '));
	await page.close();
}
await browser.close();
const failed = report.filter((r) => !r.ok).length;
console.log(`\n${report.length - failed}/${report.length} checks passed`);
process.exit(failed ? 1 : 0);
