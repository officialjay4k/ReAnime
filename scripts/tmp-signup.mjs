import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
const msgs = [];
p.on('console', (m) => msgs.push(m.type() + ' ' + m.text().slice(0, 120)));
p.on('pageerror', (e) => msgs.push('PAGEERROR ' + e.message.slice(0, 120)));
const r = await p.goto('https://ch.4kun.top/signup', { waitUntil: 'networkidle', timeout: 60000 });
await p.waitForTimeout(3000);
await p.screenshot({ path: '.tmp/shots/signup-1440.png' });
const has = await p.evaluate(() => ({
  turnstile: !!document.querySelector('.cf-turnstile, iframe[src*="challenges.cloudflare.com"]'),
  forms: [...document.querySelectorAll('input')].map((i) => i.type + ':' + (i.name || i.id)).slice(0, 8),
  text: document.body.innerText.slice(0, 300)
}));
console.log(r.status(), JSON.stringify(has).slice(0, 500));
console.log(msgs.slice(0, 5).join('\n'));
await b.close();
