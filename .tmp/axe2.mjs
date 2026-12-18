import { chromium } from 'playwright';
const base = 'http://localhost:12000';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.request.post(base + '/api/v1/auth/login', { data: { identifier: 'demo@reanime.local', password: 'demo1234' } });
const routes = ['/', '/watch/one-piece-xamk74', '/community'];
const out = [];
for (const r of routes) {
  await p.goto(base + r, { waitUntil: 'networkidle' });
  await p.waitForTimeout(600);
  await p.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js' });
  const v = await p.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a','wcag2aa','wcag21a','wcag21aa'] })).violations.map(x => x.id));
  out.push({ r, v });
}
// composer still opens
await p.goto(base + '/community', { waitUntil: 'networkidle' });
const before = await p.locator('textarea').count();
await p.locator('button:has-text("Create a post")').first().click().catch(async () => {
  await p.locator('.swap-pane button').first().click();
});
await p.waitForTimeout(500);
const after = await p.locator('textarea').count();
console.log(JSON.stringify({ out, composer: { before, after } }, null, 1));
await b.close();
