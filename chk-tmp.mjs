import { chromium } from 'playwright';
const b = await chromium.launch(); const p = await (await b.newContext({viewport:{width:1440,height:1200}})).newPage();
await p.goto('https://reanime.cz/shop', { waitUntil: 'networkidle', timeout: 90000 });
for (const tab of ['Nameplates','Profile Effects']) {
  const t = p.getByRole('button', { name: new RegExp(tab,'i') }).first();
  if (await t.count()) { await t.click(); await p.waitForTimeout(2000); }
  const n = await p.evaluate(() => ({ imgs: document.querySelectorAll('img').length, cards: document.querySelectorAll('[class*=card], [class*=item]').length, bgs: [...document.querySelectorAll('*')].map(e=>getComputedStyle(e).backgroundImage).filter(v=>v&&v!=='none').length }));
  console.log(tab, JSON.stringify(n));
}
await b.close();
