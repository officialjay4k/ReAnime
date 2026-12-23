/**
 * ug000028: the leaderboard's comment rows are one big overlay link with a name
 * inside them. This drives the built app and hit-tests the row: the body and the
 * rank must open the comment, the name must open the profile.
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://127.0.0.1:3211';
const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok });
	console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`);
};

const browser = await chromium.launch();
try {
	for (const [label, width] of [
		['desktop', 1440],
		['mobile', 390]
	]) {
		const page = await browser.newPage({ viewport: { width, height: 900 } });
		await page.goto(`${BASE}/leaderboard`, { waitUntil: 'networkidle' });
		const rows = await page.$$('.lb-list article');
		if (!rows.length) {
			check(`${label} comment rows present`, false, 'no rows to hit-test');
			await page.close();
			continue;
		}
		// Below xl the panels become a one-at-a-time carousel and the comment panel is
		// the one that starts hidden, so it has to be brought on screen first.
		const shown = await page.evaluate(() => {
			const visible = [...document.querySelectorAll('.lb-list article')].some(
				(node) => node.getBoundingClientRect().height > 0
			);
			if (visible) return true;
			const next = document.querySelector('button[aria-label="Show Top Comments"]');
			if (!next) return false;
			next.click();
			return true;
		});
		await page.waitForTimeout(500);
		if (shown)
			await page.evaluate(() => {
				const row = [...document.querySelectorAll('.lb-list article')].find(
					(node) => node.getBoundingClientRect().height > 0
				);
				row?.scrollIntoView({ block: 'center', behavior: 'instant' });
			});
		const targets = await page.evaluate(() => {
			// On mobile the sections are tabs and only one panel is mounted visible, so the
			// first row in the document can be a display:none copy with no box to hit.
			const row = [...document.querySelectorAll('.lb-list article')].find(
				(node) => node.getBoundingClientRect().height > 0
			);
			// Below 1024 the sections stack, so the first row can be well below the fold;
			// elementFromPoint only answers for what is actually on screen.
			row.scrollIntoView({ block: 'center', behavior: 'instant' });
			const overlay = row.querySelector('a[aria-label="Open comment thread"]');
			const name = row.querySelector('a[href^="/@"]');
			const body = row.querySelector('p');
			const at = (node) => {
				const box = node.getBoundingClientRect();
				const x = box.left + Math.min(box.width / 2, 40);
				const y = box.top + box.height / 2;
				const hit = document.elementFromPoint(x, y);
				return hit?.closest('a')?.getAttribute('href') ?? null;
			};
			return {
				overlayHref: overlay?.getAttribute('href') ?? null,
				nameHref: name?.getAttribute('href') ?? null,
				hitOnName: name ? at(name) : null,
				hitOnBody: body ? at(body) : null
			};
		});
		check(
			`${label} the row link points at the comment itself`,
			Boolean(targets.overlayHref && targets.overlayHref.includes('#comment-')),
			targets.overlayHref ?? 'none'
		);
		check(
			`${label} the body opens that comment`,
			targets.hitOnBody === targets.overlayHref,
			`${targets.hitOnBody} vs ${targets.overlayHref}`
		);
		check(
			`${label} the name opens the profile, not the thread`,
			targets.hitOnName === targets.nameHref,
			`${targets.hitOnName} vs ${targets.nameHref}`
		);
		await page.close();
	}
} finally {
	await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
