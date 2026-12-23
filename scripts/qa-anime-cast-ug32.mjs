/**
 * ug000032: cast and recommendations are fetched once per page component, and the
 * component survives a move from one title to the next. This walks A -> B with the
 * client router and checks that B's own cast and rail arrive.
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'http://127.0.0.1:3211';
const [A, B] = [process.argv[3], process.argv[4]];
const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok });
	console.log(`${ok ? 'PASS' : 'FAIL'} ${name} ${detail}`);
};

const browser = await chromium.launch();
try {
	const page = await browser.newPage({ viewport: { width: 1440, height: 950 } });
	const seen = [];
	page.on('request', (req) => {
		const url = new URL(req.url());
		if (/\/(characters|recommendations)$/.test(url.pathname)) seen.push(url.pathname);
	});

	await page.goto(`${BASE}/anime/${A}`, { waitUntil: 'networkidle' });
	const tabNamed = async (name) =>
		page.evaluate((label) => {
			const tab = [...document.querySelectorAll('[role="tab"]')].find((node) =>
				node.textContent?.trim().toLowerCase().startsWith(label)
			);
			tab?.click();
			return Boolean(tab);
		}, name);

	await tabNamed('cast');
	await page.waitForTimeout(2500);
	const first = await page.evaluate(() => {
		const row = document.querySelector('.cast-row');
		return {
			text: row?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 60) ?? '',
			count: document.querySelectorAll('.cast-row').length
		};
	});
	check('title A shows a cast', first.count > 0, `${first.count} rows: ${first.text}`);

	// The way a reader actually moves on: a card in the recommendations rail. That is a
	// client-side navigation, so the page component is reused rather than remounted.
	await tabNamed('recommendation');
	await page.waitForTimeout(2500);
	const moved = await page.evaluate(() => {
		const link = [...document.querySelectorAll('a[href*="/anime/"]')].find(
			(node) =>
				node.closest('[role="tabpanel"], section, div') && node.getBoundingClientRect().height > 40
		);
		link?.setAttribute('data-qa-target', '1');
		return link?.getAttribute('href') ?? null;
	});
	check('the rail offers a next title', Boolean(moved), moved ?? 'no link found');
	if (moved) {
		await page.click('a[data-qa-target="1"]');
		await page.waitForURL((url) => !url.pathname.endsWith(A), { timeout: 15000 }).catch(() => {});
	}
	const landed = new URL(page.url()).pathname.replace('/anime/', '');
	await page.waitForTimeout(1500);
	await tabNamed('cast');
	// A title nobody has opened yet resolves upstream the first time, which can take
	// several seconds, so poll for rows rather than sampling once.
	let second = { text: '', count: 0 };
	for (let i = 0; i < 15; i++) {
		second = await page.evaluate(() => {
			const row = document.querySelector('.cast-row');
			return {
				text: row?.textContent?.replace(/\s+/g, ' ').trim().slice(0, 60) ?? '',
				count: document.querySelectorAll('.cast-row').length
			};
		});
		if (second.count > 0) break;
		await page.waitForTimeout(1000);
	}
	const askedForB = seen.filter((path) => path.includes(landed));
	check(
		'moving to title B asks for B’s cast',
		askedForB.length > 0,
		seen.join(' , ') || 'no requests'
	);
	check('title B does not keep title A’s cast', second.count > 0 && second.text !== first.text);
} finally {
	await browser.close();
}
const failed = results.filter((r) => !r.ok).length;
console.log(`\n${results.length - failed}/${results.length} checks passed`);
process.exit(failed ? 1 : 0);
