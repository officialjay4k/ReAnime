/**
 * Tries to find the reference art for every catalogue item whose filename did
 * not match its id on the first pass, then rewrites the catalogue and the
 * client art map with whatever resolved.
 *
 *   RE_USER=... RE_PASS=... node scripts/match-cosmetics.mjs
 */
import { chromium } from 'playwright';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';

const catalogPath = 'src/lib/server/shop-catalog.ts';
const source = readFileSync(catalogPath, 'utf8');
const items = JSON.parse(source.slice(source.indexOf('= [') + 2, source.lastIndexOf(']') + 1));

const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const credentials = { user: process.env.RE_USER, pass: process.env.RE_PASS };
if (credentials.user) {
	await page.goto('https://reanime.cz', { waitUntil: 'domcontentloaded' });
	await page.evaluate(
		async ([i, p]) =>
			fetch('/api/v1/auth/login', {
				method: 'POST',
				credentials: 'include',
				headers: { 'content-type': 'application/json' },
				body: JSON.stringify({ identifier: i, password: p })
			}),
		[credentials.user, credentials.pass]
	);
}

const variants = (id) => {
	const bases = [id, id.replace(/\s+/g, '_'), id.replace(/\s+/g, '-'), id.replace(/[\s-]+/g, '')];
	return [...new Set(bases.flatMap((b) => [b, b.toLowerCase()]))];
};
const hosts = [
	['https://reanime.cz', 'profile-effects'],
	['https://reanime.cz', 'nameplates'],
	['https://reanime.cz', 'avatar-decorations'],
	['https://static.anicdn.cc', 'avatar-decorations']
];
const exts = ['avif', 'webp', 'png'];
const suffixes = ['', '-sm', '-b-sm', '-a-sm', '-lg', '-b', '-a'];
const fileFor = (v, suffix, ext) => `${v}${suffix}.${ext}`;

let fetched = 0;
for (const item of items) {
	if (item.image) continue;
	outer: for (const v of variants(item.id)) {
		for (const [host, dir] of hosts) {
			for (const ext of exts) {
				const file = `static/cosmetics/${v}.${ext}`;
				if (!existsSync(file)) {
					const res = await page.request.get(`${host}/${dir}/${v}.${ext}`).catch(() => null);
					const res2 = res;
if (!res2 || !res2.ok() || !(res2.headers()['content-type'] || '').startsWith('image')) continue;
					writeFileSync(file, await res.body());
					fetched++;
				}
				item.image = `/cosmetics/${fileFor(v, suffix, ext)}`;
				break outer;
			}
		}
	}
}
await browser.close();

const have = new Set(readdirSync('static/cosmetics'));
for (const item of items) {
	if (item.image && !have.has(item.image.replace('/cosmetics/', ''))) item.image = null;
}

const header = source.slice(0, source.indexOf('export const UPSTREAM_CATALOG'));
writeFileSync(catalogPath, `${header}export const UPSTREAM_CATALOG: CatalogItem[] = ${JSON.stringify(items, null, '\t')};\n`);

const art = Object.fromEntries(items.filter((i) => i.image).map((i) => [i.id, i.image]));
const names = Object.fromEntries(items.map((i) => [i.id, i.name]));
writeFileSync(
	'src/lib/cosmetics.ts',
	`/** Client-safe view of the extracted cosmetics: id -> mirrored art. */\nexport const FRAME_ART: Record<string, string> = ${JSON.stringify(art, null, 1)};\nexport const COSMETIC_NAMES: Record<string, string> = ${JSON.stringify(names)};\n`
);

console.log(`new files: ${fetched}`);
console.log(`items with art: ${Object.keys(art).length}/${items.length}`);
const missing = items.filter((i) => !i.image).map((i) => i.id);
if (missing.length) console.log('still unmatched:', missing.join(', '));
