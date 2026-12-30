import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto('https://ch.4kun.top/home', { waitUntil: 'networkidle', timeout: 60000 });
await p.getByRole('button', { name: /sign in/i }).first().click().catch(() => {});
await p.waitForTimeout(1500);
const link = p.getByText(/sign up|create account|register/i).first();
await link.click({ timeout: 5000 }).catch(() => {});
await p.waitForTimeout(2500);
await p.screenshot({ path: '.tmp/shots/signup-modal-1440.png' });
const info = await p.evaluate(() => ({
  turnstile: !!document.querySelector('.cf-turnstile, iframe[src*="challenges.cloudflare.com"], [data-turnstile]'),
  body: document.body.innerText.slice(0, 400)
}));
console.log(JSON.stringify(info).slice(0, 600));
await b.close();
