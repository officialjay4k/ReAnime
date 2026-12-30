import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const errs = [];
p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 160)); });
p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 160)));
for (const u of ['/watch/naruto-bjfend/1', '/watch/naruto-bjfend']) {
  const r = await p.goto('https://ch.4kun.top' + u, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => null);
  await p.waitForTimeout(2500);
  console.log(u, '->', r && r.status(), 'url', p.url());
  await p.screenshot({ path: '.tmp/shots/watch' + u.replace(/\//g, '_') + '-1440.png' });
}
console.log('errors', JSON.stringify(errs.slice(0, 6)));
await b.close();
