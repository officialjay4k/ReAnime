// Copies every JS chunk, stylesheet, font and image reanime.cz serves to a real
// browser session, into docs/reanime-notes/bundles/. The compiled Svelte chunks
// embed the component markup (class strings, DOM order, aria labels), so they are
// the closest thing to source we can get: extraction reads them instead of
// guessing what a component looks like.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const BASE = 'https://reanime.cz';
const ROUTES = process.argv.slice(2).length ? process.argv.slice(2) : ['/home'];
const OUT = 'docs/reanime-notes/bundles';

const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
const page = await ctx.newPage();
const urls = new Set();

for (const route of ROUTES) {
  await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2000);
  const found = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((n) => n.startsWith(location.origin) && /\.(js|css|woff2?|png|jpe?g|webp|svg)(\?|$)/.test(n))
  );
  found.forEach((u) => urls.add(u));
  console.log(route, 'resources:', found.length);
}

let saved = 0;
for (const url of urls) {
  const { pathname } = new URL(url);
  const target = join(OUT, pathname);
  if (existsSync(target)) continue;
  const res = await ctx.request.get(url).catch(() => null);
  if (!res || !res.ok()) continue;
  const body = await res.body();
  mkdirSync(dirname(target), { recursive: true });
  writeFileSync(target, body);
  saved++;
}
console.log('saved', saved, 'of', urls.size);
await browser.close();
