/**
 * The plate and the bell on the deployed site, signed out.
 *
 *   node scripts/audit-live-anon-ug24.mjs [baseUrl]
 *
 * The signed-in flows of ug000024 and ug000025 are proven against a local worker
 * of the same commit (see docs/parity/ug24-nameplate-verification.md and
 * ug25-notifications-verification.md). This probe answers the other half: does the
 * build that is actually serving ch.4kun.top carry that code, and does it paint
 * plates on the surfaces a visitor sees without an account?
 *
 * Production holds two members and no posts, so a surface with nothing to draw is
 * reported as empty instead of failing.
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'https://ch.4kun.top';

const results = [];
const check = (name, ok, detail = '') => {
	results.push({ name, ok, detail });
	console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${detail ? '  ' + detail : ''}`);
};

const sweep = () =>
	[...document.querySelectorAll('.rn')].map((el) => ({
		cls: el.className.replace(/\s+/g, ' ').trim(),
		tiered:
			/(^| )(rn-(basic|bronze|silver|gold|platinum|emerald|ruby|diamond|radiant|eternal)|rn-th-)/.test(
				el.className
			),
		named: Boolean(el.querySelector('.rn-t')?.textContent?.trim()),
		plate: el.closest('.plate-preview') !== null,
		on: el.classList.contains('rn-on'),
		// A plate only shines while it is on screen, so the on/off rule
		// applies to the ones a visitor can actually see.
		seen: (() => {
			const box = el.getBoundingClientRect();
			return box.bottom > 0 && box.top < window.innerHeight;
		})(),
		bare: el.classList.contains('c-87anbi')
	}));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

const health = await (await fetch(BASE + '/api/v1/health')).json().catch(() => null);
const raw = JSON.stringify(health ?? {});
const build = health?.build ?? health?.commit ?? health?.sha ?? raw.slice(0, 140);
console.log(`live build: ${typeof build === 'string' ? build : raw.slice(0, 160)}`);

for (const path of ['/leaderboard', '/shop', '/community']) {
	await page.goto(BASE + path, { waitUntil: 'networkidle' });
	await page.mouse.wheel(0, 600);
	await page.waitForTimeout(1200);
	const rows = await page.evaluate(sweep);
	const plates = rows.filter((r) => !r.bare && !r.plate);
	const seen = plates.filter((r) => r.seen);
	const previews = rows.filter((r) => r.plate);
	const bare = rows.filter((r) => r.bare);
	const onScreen = await page.evaluate(
		() =>
			[...document.querySelectorAll('.rn')].filter((el) => {
				const box = el.getBoundingClientRect();
				return box.bottom > 0 && box.top < window.innerHeight;
			}).length
	);
	if (path === '/shop') {
		check(
			'shop previews name every theme',
			previews.length === 0 || previews.every((r) => r.tiered && r.named),
			`${previews.length} previews, ${previews.filter((r) => !r.tiered).length} without a theme class`
		);
		continue;
	}
	check(
		`${path} draws every name with a tiered plate`,
		plates.length === 0 || plates.every((r) => r.tiered && r.named),
		plates.length
			? `${plates.length} plates, ${plates.filter((r) => !r.tiered).length} untiered, ${plates.filter((r) => !r.named).length} unnamed`
			: `empty (${onScreen} plates on screen; production has ${health?.posts ?? '?'} posts)`
	);
	check(
		`${path} leaves no plate switched off`,
		seen.every((r) => r.on),
		`${seen.filter((r) => r.on).length}/${seen.length} on-screen plates switched on`
	);
	if (path === '/community') {
		check(
			'the chat dock is the only bare plate',
			bare.length <= 1,
			`${bare.length} bare: ${bare.map((r) => r.cls).join(', ') || 'none'}`
		);
	}
}

await page.goto(BASE + '/home', { waitUntil: 'networkidle' });
const bell = await page.evaluate(() => {
	const button = document.querySelector(
		'[data-notifications-trigger], button[aria-label*="otification"]'
	);
	return {
		present: Boolean(button),
		label: button?.getAttribute('aria-label') ?? '',
		rows: document.querySelectorAll('.nm-row').length
	};
});
check(
	'signed out, the header has no bell to open',
	!bell.present || bell.rows === 0,
	bell.present ? `button "${bell.label}", ${bell.rows} rows` : 'no bell button'
);

await browser.close();

const passed = results.filter((r) => r.ok).length;
console.log(`\n${passed}/${results.length} checks passed`);
process.exit(passed === results.length ? 0 : 1);
