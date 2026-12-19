import { chromium } from 'playwright';
import { readFileSync, writeFileSync, readdirSync, existsSync } from 'node:fs';
const items = JSON.parse(readFileSync('docs/reanime-notes/shop-items.json', 'utf8'));
const missing = JSON.parse(readFileSync('/tmp/missing.json', 'utf8'));
const browser = await chromium.launch();
const page = await (await browser.newContext()).newPage();
const variants = (id) => {
  const slug = id.replace(/\s+/g, '_');
  const dash = id.replace(/\s+/g, '-');
  return [...new Set([id, slug, dash, id.toLowerCase(), slug.toLowerCase(), dash.toLowerCase()])];
};
let got = 0;
for (const id of missing) {
  for (const v of variants(id)) {
    for (const [dir, ext] of [['profile-effects', 'avif'], ['avatar-decorations', 'avif'], ['profile-effects', 'webp'], ['profile-effects', 'png']]) {
      const host = dir === 'avatar-decorations' ? 'https://static.anicdn.cc' : 'https://reanime.cz';
      const url = `${host}/${dir}/${v}.${ext}`;
      const file = `static/cosmetics/${v}.${ext}`;
      if (existsSync(file)) continue;
      const res = await page.request.get(url).catch(() => null);
      if (res && res.ok() && (res.headers()['content-type'] || '').startsWith('image')) {
        writeFileSync(file, await res.body());
        got++;
        break;
      }
    }
  }
}
console.log('extra assets', got);
await browser.close();

const have = new Set(readdirSync('static/cosmetics'));
const pick = (id) => {
  for (const v of variants(id)) for (const ext of ['avif', 'webp', 'png']) if (have.has(`${v}.${ext}`)) return `/cosmetics/${v}.${ext}`;
  return null;
};
const clean = items.map((i) => ({
  type: i.type,
  id: i.id,
  name: i.name,
  description: i.description ?? '',
  price: i.price ?? 0,
  rarity: i.rarity ?? undefined,
  seasonId: i.seasonId ?? undefined,
  claims: i.claims ?? 0,
  image: pick(i.id)
}));
const src = `/**
 * The shop exactly as reanime.cz serves it: every item, name, description,
 * price, rarity, season and claim count, captured by scripts/extract-shop.mjs
 * (raw payload in docs/reanime-notes/shop-extract.json). Art is the site's own
 * avatar decoration and profile effect files, mirrored into static/cosmetics.
 *
 * Regenerate with: RE_USER=... RE_PASS=... node scripts/extract-shop.mjs
 */

export interface CatalogItem {
\ttype: 'frame' | 'nameplate' | 'profile_effect' | 'boost';
\tid: string;
\tname: string;
\tdescription: string;
\tprice: number;
\trarity?: 'common' | 'rare' | 'legendary' | 'mythic' | 'ultra_mythic';
\tseasonId?: string;
\tclaims?: number;
\timage: string | null;
}

export const UPSTREAM_CATALOG: CatalogItem[] = ${JSON.stringify(clean, null, '\t')};
`;
writeFileSync('src/lib/server/shop-catalog.ts', src);
const withArt = clean.filter((i) => i.image).length;
console.log(`catalog: ${clean.length} items, ${withArt} with art`);
console.log('by type', JSON.stringify(clean.reduce((a, i) => ((a[i.type] = (a[i.type] ?? 0) + 1), a), {})));
