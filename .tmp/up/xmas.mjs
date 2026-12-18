import { chromium } from 'playwright';
import fs from 'node:fs';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto('https://reanime.cz/home', { waitUntil: 'networkidle' });
await p.waitForTimeout(1000);
const btn = p.locator('.xt');
const before = {
  pressed: await btn.getAttribute('aria-pressed'),
  label: await btn.getAttribute('aria-label'),
  title: await btn.getAttribute('title'),
  htmlClass: await p.evaluate(() => document.documentElement.className),
  ls: await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage))))
};
await btn.click();
await p.waitForTimeout(1200);
const after = {
  pressed: await btn.getAttribute('aria-pressed'),
  label: await btn.getAttribute('aria-label'),
  title: await btn.getAttribute('title'),
  htmlClass: await p.evaluate(() => document.documentElement.className),
  ls: await p.evaluate(() => JSON.stringify(Object.fromEntries(Object.entries(localStorage)))),
  snowCanvases: await p.evaluate(() => document.querySelectorAll('canvas').length),
  snowNodes: await p.evaluate(() => document.querySelectorAll('[class*=snow],[class*=xs],[id*=snow]').length)
};
await p.screenshot({ path: '.tmp/up/xmas-on.png' });
// hover for tooltip
await btn.hover();
await p.waitForTimeout(900);
const tip = p.locator('.xt-tip');
const tipTxt = await tip.count() ? await tip.innerText() : '-';
await p.screenshot({ path: '.tmp/up/xmas-tip.png' });
console.log(JSON.stringify({ before, after, tipTxt }, null, 1));
fs.writeFileSync('.tmp/up/xmas-dom.html', await p.content());
await b.close();
