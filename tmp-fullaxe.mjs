import { chromium } from 'playwright';
import { AxeBuilder } from '@axe-core/playwright';
const B = 'http://127.0.0.1:12000';
const routes = ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/community', '/shop', '/profile', '/profile/preferences', '/schedule', '/news', '/xp', '/watch/naruto-bjfend', '/notifications', '/messages', '/friends', '/watchlist', '/lists', '/watch2gether', '/leaderboard', '/quests', '/continue-watching', '/login', '/register', '/guides', '/guides/level-system', '/requests'];
const r = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' }) });
const [name, value] = (r.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
for (const w of [1440, 390]) {
  const ctx = await browser.newContext({ viewport: { width: w, height: w === 390 ? 844 : 900 }, hasTouch: w === 390, isMobile: w === 390 });
  await ctx.route('**/api/v1/chat/stream*', (x) => x.abort());
  await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
  const page = await ctx.newPage();
  const tally = {};
  for (const route of routes) {
    await page.goto(B + route, { waitUntil: 'domcontentloaded' }).catch(() => {});
    await page.waitForTimeout(1400);
    const res = await new AxeBuilder({ page }).analyze();
    for (const v of res.violations) {
      if (!['critical', 'serious'].includes(v.impact)) continue;
      const key = `${v.id} (${v.impact})`;
      tally[key] = tally[key] || [];
      tally[key].push(`${route}x${v.nodes.length}`);
    }
  }
  console.log(`\n== ${w}px ==`);
  for (const [k, v] of Object.entries(tally)) console.log(` ${k}: ${v.join(' ')}`);
  if (!Object.keys(tally).length) console.log(' none');
  await ctx.close();
}
await browser.close();
