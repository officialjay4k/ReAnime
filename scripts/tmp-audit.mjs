import { chromium } from 'playwright';
const routes = ['/news', '/watchlist', '/leaderboard', '/xp', '/notifications', '/friends', '/parties', '/watch2gether', '/collection', '/continue-watching', '/quests', '/random', '/lists'];
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
for (const r of routes) {
  const p = await ctx.newPage();
  const errs = [];
  p.on('console', (m) => { if (m.type() === 'error') errs.push(m.text().slice(0, 120)); });
  p.on('pageerror', (e) => errs.push('PAGEERROR ' + e.message.slice(0, 120)));
  const res = await p.goto('https://ch.4kun.top' + r, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => null);
  await p.waitForTimeout(900);
  await p.screenshot({ path: '.tmp/shots/a' + r.replace(/\//g, '_') + '-1440.png' });
  console.log(r.padEnd(20), res && res.status(), errs.length ? JSON.stringify(errs.slice(0, 2)) : '');
  await p.close();
}
await b.close();
