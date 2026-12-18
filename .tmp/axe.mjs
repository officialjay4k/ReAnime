import { chromium } from 'playwright';
const base = 'http://localhost:12000';
const routes = ['/', '/guides', '/watch2gether', '/watch/one-piece-xamk74', '/community', '/news', '/schedule', '/search?q=one', '/quests'];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.request.post(base + '/api/v1/auth/login', { data: { identifier: 'demo@reanime.local', password: 'demo1234' } });
await p.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js' }).catch(() => {});
const rows = [];
for (const r of routes) {
  await p.goto(base + r, { waitUntil: 'networkidle' });
  await p.waitForTimeout(700);
  await p.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js' });
  const res = await p.evaluate(async () => {
    const out = await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] });
    return out.violations.map((v) => ({ id: v.id, impact: v.impact, n: v.nodes.length, sample: v.nodes[0]?.target?.join(' ') }));
  });
  rows.push({ r, v: res });
}
console.log(JSON.stringify(rows, null, 1));
await b.close();
