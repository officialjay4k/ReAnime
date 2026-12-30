import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 390, height: 844 } })).newPage();
await p.goto('https://ch.4kun.top/anime/naruto-bjfend', { waitUntil: 'networkidle', timeout: 60000 });
const btn = p.getByRole('button', { name: /read more/i });
await btn.scrollIntoViewIfNeeded({ timeout: 10000 }).catch(() => {});
await p.waitForTimeout(600);
const box = await btn.boundingBox().catch(() => null);
console.log('read more box', JSON.stringify(box));
await p.screenshot({ path: '.tmp/shots/v-readmore-390.png' });
if (box) {
  await btn.click();
  await p.waitForTimeout(700);
  const after = await p.getByRole('button', { name: /show less/i }).count();
  console.log('show less present', after);
  await p.screenshot({ path: '.tmp/shots/v-readmore-open-390.png' });
}
await b.close();
