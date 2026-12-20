import { chromium } from 'playwright';
const B = 'http://127.0.0.1:12000';
const login = await fetch(B + '/api/v1/auth/login', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'perf-probe@example.test', password: 'probe-pass-1234' }) });
const [name, value] = (login.headers.get('set-cookie') || '').split(';')[0].split('=');
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name, value, domain: '127.0.0.1', path: '/' }]);
const page = await ctx.newPage();
await page.goto(B + '/search?q=naruto', { waitUntil: 'networkidle' });
await page.waitForTimeout(400);
const info = await page.evaluate(() => {
  const input = document.querySelector('input.search-input');
  input.focus();
  const cs = getComputedStyle(input);
  const radio = document.querySelector('input.custom-radio');
  const rcs = radio ? getComputedStyle(radio) : null;
  return {
    inputOutline: `${cs.outlineStyle} ${cs.outlineWidth}`,
    inputShadow: cs.boxShadow.slice(0, 60),
    inputRect: input.getBoundingClientRect().toJSON(),
    radioRect: radio ? radio.getBoundingClientRect().toJSON() : null,
    radioOpacity: rcs?.opacity, radioPos: rcs?.position, radioAppearance: rcs?.appearance,
    matchesFocusVisible: input.matches(':focus-visible'),
  };
});
console.log(JSON.stringify(info, null, 1));
await browser.close();
