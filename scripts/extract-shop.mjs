/**
 * Pulls the shop catalogue off reanime.cz exactly as the site serves it.
 *
 *   RE_USER=... RE_PASS=... node scripts/extract-shop.mjs
 *
 * Writes docs/reanime-notes/shop-extract.json (raw payloads) and
 * docs/reanime-notes/shop-items.json (flat items + image URLs).
 */
import { chromium } from 'playwright';
import { writeFileSync, mkdirSync } from 'node:fs';

const base = 'https://reanime.cz';
const user = process.env.RE_USER;
const pass = process.env.RE_PASS;
if (!user || !pass) {
	console.error('RE_USER / RE_PASS required (never hard-coded)');
	process.exit(1);
}

const browser = await chromium.launch();
const context = await browser.newContext({
	userAgent:
		'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
});
const page = await context.newPage();

await page.goto(base, { waitUntil: 'domcontentloaded', timeout: 60000 });

const login = await page.evaluate(
	async ([identifier, password]) => {
		const res = await fetch('/api/v1/auth/login', {
			method: 'POST',
			credentials: 'include',
			headers: { 'content-type': 'application/json' },
			body: JSON.stringify({ identifier, password })
		});
		return { status: res.status, body: (await res.text()).slice(0, 200) };
	},
	[user, pass]
);
console.log('login', login.status, login.status === 200 ? 'ok' : login.body);

const grab = async (path) => {
	const res = await page.evaluate(async (p) => {
		const r = await fetch(p, { credentials: 'include' });
		return { status: r.status, text: await r.text() };
	}, path);
	let json = null;
	try {
		json = JSON.parse(res.text);
	} catch {
		json = null;
	}
	console.log(path, res.status, json ? 'json' : res.text.slice(0, 80));
	return { status: res.status, json, text: res.text };
};

const shop = await grab('/api/v1/shop');
const frames = await grab('/api/v1/frames');
const nameplates = await grab('/api/v1/nameplates');
const effects = await grab('/api/v1/profile-effects');

mkdirSync('docs/reanime-notes', { recursive: true });
writeFileSync(
	'docs/reanime-notes/shop-extract.json',
	JSON.stringify({ capturedAt: new Date().toISOString(), shop: shop.json, frames: frames.json, nameplates: nameplates.json, effects: effects.json }, null, 1)
);

const items = [];
for (const category of shop.json?.categories ?? []) {
	for (const item of category.items ?? []) items.push({ ...item, category: category.name, seasonName: category.name });
}
for (const key of ['frames', 'nameplates', 'effects']) {
	const payload = { frames, nameplates, effects }[key]?.json;
	for (const item of payload?.[key] ?? []) {
		if (!items.some((i) => i.id === item.id)) items.push(item);
	}
}
writeFileSync('docs/reanime-notes/shop-items.json', JSON.stringify(items, null, 1));

console.log(`items: ${items.length}`);
const byType = {};
for (const item of items) byType[item.type] = (byType[item.type] ?? 0) + 1;
console.log('by type', byType);
console.log('sample', JSON.stringify(items[0], null, 1));
const withImage = items.filter((i) => i.image || i.icon || i.src || i.url).length;
console.log(`items carrying an image field: ${withImage}`);
console.log('image fields seen:', [...new Set(items.flatMap((i) => Object.keys(i).filter((k) => /image|icon|src|url|asset/i.test(k))))].join(', '));
await browser.close();
