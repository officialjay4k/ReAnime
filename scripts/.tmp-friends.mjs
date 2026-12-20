import { chromium } from 'playwright';
const B = 'http://127.0.0.1:12003';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const r = await ctx.request.post(B + '/api/v1/auth/login', { data: { identifier: 'peer-probe@example.test', password: 'peer-pass-1234' } });
console.log('login', r.status());
const page = await ctx.newPage();
page.on('response', async (res) => {
if (res.url().includes('/friends/requests')) console.log('net', res.status(), (await res.text()).slice(0, 200));
});
await page.goto(B + '/friends', { waitUntil: 'networkidle' });
console.log('tabs:', await page.locator('nav[aria-label="Friend sections"] button').allTextContents());
await page.locator('nav[aria-label="Friend sections"] button', { hasText: /^Requests/ }).click();
await page.waitForTimeout(600);
console.log('list text:', (await page.locator('section, main').first().innerText()).split('\n').slice(0, 24).join(' | '));
await browser.close();
