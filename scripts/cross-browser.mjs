import { chromium, firefox, webkit } from 'playwright';

const B = process.env.AUDIT_BASE ?? 'http://127.0.0.1:12003';
const login = await fetch(B + '/api/v1/auth/login', {
  method: 'POST', headers: { 'content-type': 'application/json' },
  body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' })
});
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const routes = ['/', '/home', '/search?q=naruto', '/anime/naruto-bjfend', '/community', '/shop', '/xp'];

for (const [label, engine] of [['chromium', chromium], ['firefox', firefox], ['webkit', webkit]]) {
  let browser;
  try {
    browser = await engine.launch();
  } catch (e) {
    console.log(label, 'unavailable:', e.message.split('\n')[0].slice(0, 90));
    continue;
  }
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
  const page = await ctx.newPage();
  const problems = [];
  page.on('pageerror', (e) => problems.push('pageerror: ' + e.message.slice(0, 80)));
  page.on('console', (m) => { if (m.type() === 'error') problems.push('console: ' + m.text().slice(0, 80)); });
  const rows = [];
  for (const r of routes) {
    problems.length = 0;
    const resp = await page.goto(B + r, { waitUntil: 'networkidle', timeout: 30000 }).catch((e) => ({ status: () => 'ERR ' + e.message.slice(0, 40) }));
    const status = typeof resp.status === 'function' ? resp.status() : resp.status;
    const painted = await page.evaluate(() => document.body.innerText.trim().length).catch(() => 0);
    rows.push(`${r} ${status} ${painted}ch${problems.length ? ` [${[...new Set(problems)].slice(0, 2).join('; ')}]` : ''}`);
  }
  console.log(`\n${label}:`);
  for (const row of rows) console.log('  ', row);
  await browser.close();
}
