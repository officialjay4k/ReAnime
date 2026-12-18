import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const out = {};
for (const [name, url] of [['watch2gether','/watch2gether'],['watch','/watch/one-piece-xamk74'],['community','/community'],['news','/news'],['schedule','/schedule']]) {
  const res = await p.goto('https://ch.4kun.top' + url, { waitUntil: 'networkidle' });
  out[name] = { status: res.status(), h1: await p.locator('h1').first().innerText().catch(() => '-') };
}
await p.goto('https://ch.4kun.top/watch2gether', { waitUntil: 'networkidle' });
out.w2gTabs = await p.getByRole('tab').count().catch(() => 0);
out.w2gText = (await p.locator('main').innerText()).slice(0, 70).replace(/\n/g, ' | ');
console.log(JSON.stringify(out, null, 1));
await b.close();
