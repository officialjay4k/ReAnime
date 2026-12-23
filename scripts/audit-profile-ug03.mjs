/**
 * The public profile (ug000003), measured against the reference page by page.
 *
 * The two pages share no class names once Tailwind is compiled, so the comparison
 * is anatomical: every element that carries its own text is recorded with its box,
 * font size, weight and colour, in reading order. Two lists printed side by side
 * make a missing row, a shifted block or a different type scale visible without
 * reading either stylesheet.
 *
 *   node scripts/audit-profile-ug03.mjs            # compare ref and live
 *   node scripts/audit-profile-ug03.mjs --shots    # also write docs/parity/*
 */
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const REF = process.env.REF_ORIGIN ?? 'https://reanime.cz';
const OURS = process.env.OUR_ORIGIN ?? 'https://ch.4kun.top';
const USER = process.env.PROFILE_USER ?? 'J5rdyn';
const shots = process.argv.includes('--shots');
const VIEWPORTS = [
	{ name: 'desktop', width: 1440, height: 1000 },
	{ name: 'mobile', width: 390, height: 844 }
];

const anatomy = () =>
	Array.from(document.querySelectorAll('body *'))
		.filter((el) => {
			if (el.closest('script,style,noscript,svg')) return false;
			if (!Array.from(el.childNodes).some((n) => n.nodeType === 3 && n.textContent.trim()))
				return false;
			const box = el.getBoundingClientRect();
			return box.width > 0 && box.height > 0;
		})
		.map((el) => {
			const box = el.getBoundingClientRect();
			const cs = getComputedStyle(el);
			return {
				text: (el.textContent ?? '').replace(/\s+/g, ' ').trim().slice(0, 48),
				tag: el.tagName.toLowerCase(),
				x: Math.round(box.x),
				y: Math.round(box.y + window.scrollY),
				w: Math.round(box.width),
				h: Math.round(box.height),
				size: parseFloat(cs.fontSize),
				weight: cs.fontWeight,
				color: cs.color,
				radius: cs.borderRadius === '0px' ? '' : cs.borderRadius
			};
		})
		.sort((a, b) => a.y - b.y || a.x - b.x);

const measure = async (browser, origin, viewport) => {
	const page = await browser.newPage({ viewport });
	await page.goto(`${origin}/@${USER}`, { waitUntil: 'domcontentloaded', timeout: 60_000 });
	await page.waitForTimeout(2_500);
	// Start the page at the profile's own content: the reference has a sidebar and a
	// header, and comparing those is a different card.
	const rows = await page.evaluate(anatomy);
	const title = await page.title();
	if (shots) {
		mkdirSync('docs/parity', { recursive: true });
		await page.screenshot({
			path: `docs/parity/ug03-profile-${origin.includes('reanime.cz') ? 'ref' : 'ours'}-${viewport.name}.png`,
			fullPage: true
		});
	}
	await page.close();
	return { rows, title };
};

const fmt = (r) =>
	`${r.text.padEnd(30)} ${r.tag.padEnd(4)} ${String(r.size).padStart(5)}px ${r.weight.padStart(3)} x=${String(r.x).padStart(4)} y=${String(r.y).padStart(4)} ${String(r.w).padStart(4)}x${String(r.h).padEnd(3)}`;

const browser = await chromium.launch();
for (const viewport of VIEWPORTS) {
	const ref = await measure(browser, REF, viewport);
	const ours = await measure(browser, OURS, viewport);
	console.log(`\n================ ${viewport.name} ${viewport.width}x${viewport.height}`);
	console.log(`ref title:  ${ref.title}`);
	console.log(`ours title: ${ours.title}`);
	const n = Math.max(ref.rows.length, ours.rows.length);
	console.log('\n--- reference'.padEnd(72) + '| ours');
	for (let i = 0; i < Math.min(n, 90); i++) {
		const a = ref.rows[i] ? fmt(ref.rows[i]) : ''.padEnd(70);
		const b = ours.rows[i] ? fmt(ours.rows[i]) : '';
		console.log(`${a} | ${b}`);
	}
	console.log(`\nrows: ref=${ref.rows.length} ours=${ours.rows.length}`);
}
await browser.close();
