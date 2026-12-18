import { chromium } from 'playwright';
import fs from 'node:fs';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
const p = await ctx.newPage();
await p.goto('https://reanime.cz/home', { waitUntil: 'networkidle' });
await p.waitForTimeout(1500);
// capture pre-toggle and during-toggle DOM
const snap = async (tag) => {
  const html = await p.evaluate(() => ({
    root: document.documentElement.className,
    xo: document.querySelector('.xo')?.outerHTML ?? null,
    xs: document.querySelector('.xs')?.outerHTML ?? null,
    toast: document.querySelector('[class*=toast], [role=status]')?.textContent ?? null
  }));
  fs.writeFileSync(`.tmp/up/xmas-${tag}.json`, JSON.stringify(html, null, 1).slice(0, 200000));
  return { root: html.root, xoLen: html.xo?.length ?? 0, xsLen: html.xs?.length ?? 0 };
};
console.log('pre', await snap('pre'));
await p.locator('.xt').click();
await p.waitForTimeout(300); console.log('t300', await snap('t300'));
await p.waitForTimeout(1500); console.log('t1800', await snap('t1800'));
await p.waitForTimeout(2500); console.log('t4300', await snap('t4300'));
await p.screenshot({ path: '.tmp/up/xmas-after.png' });
await b.close();
