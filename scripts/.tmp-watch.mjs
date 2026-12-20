import { chromium } from 'playwright';
const B = 'http://127.0.0.1:12003';
const r = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' }) });
const [n, v] = (r.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: n, value: v, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
const bad = [];
page.on('console', (m) => { if (m.type() === 'error') bad.push(m.text().slice(0, 120)); });
page.on('response', (res) => { if (res.status() >= 400) bad.push(res.status() + ' ' + res.url().replace(B, '').slice(0, 90)); });
await page.goto(B + '/watch/one-piece-xamk74?ep=1', { waitUntil: 'networkidle', timeout: 45000 }).catch(() => {});
await page.waitForTimeout(4000);
const info = await page.evaluate(() => ({
video: !!document.querySelector('video'),
videoSrc: document.querySelector('video')?.currentSrc?.slice(0, 80) || null,
tracks: document.querySelectorAll('track').length,
buttons: [...document.querySelectorAll('button')].filter((b) => b.getBoundingClientRect().height > 0).map((b) => (b.getAttribute('aria-label') || b.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 22)).slice(0, 30),
episodes: document.querySelectorAll('[class*="episode"]').length,
heading: document.querySelector('h1')?.textContent?.trim().slice(0, 60) || null
}));
console.log(JSON.stringify(info, null, 1).slice(0, 1400));
console.log('errors:', JSON.stringify([...new Set(bad)].slice(0, 8), null, 1));
await browser.close();
