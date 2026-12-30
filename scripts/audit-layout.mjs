/**
 * Layout sweep: loads every route at phone, tablet and desktop widths and reports
 * the two failures a screenshot cannot argue with — a page that scrolls sideways
 * and an element that pushes past the viewport edge.
 *
 *   node scripts/audit-layout.mjs [baseUrl]
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? process.env.AUDIT_BASE ?? 'https://ch.4kun.top';
const ROUTES = [
'/',
'/home',
'/search',
'/schedule',
'/news',
'/community',
'/anime/naruto-bjfend',
'/lists',
'/profile',
'/settings',
'/shop',
'/quests',
'/xp',
'/leaderboard',
'/watch2gether',
'/guides',
'/support'
];
const WIDTHS = [390, 768, 1440, 1920];

const browser = await chromium.launch();
let bad = 0;
for (const width of WIDTHS) {
const ctx = await browser.newContext({ viewport: { width, height: 900 } });
const page = await ctx.newPage();
for (const route of ROUTES) {
await page.goto(BASE + route, { waitUntil: 'load', timeout: 45_000 }).catch(() => null);
await page.waitForTimeout(400);
const report = await page.evaluate(() => {
const doc = document.documentElement;
const overflow = doc.scrollWidth - window.innerWidth;
const wide = [...document.querySelectorAll('body *')]
.filter((el) => {
const r = el.getBoundingClientRect();
return r.width > 0 && r.right > window.innerWidth + 2 && getComputedStyle(el).position !== 'fixed';
})
.slice(0, 3)
.map((el) => `${el.tagName.toLowerCase()}.${String(el.className).split(' ')[0]}`);
return { overflow, wide };
});
if (report.overflow > 2) {
bad++;
console.log(`FAIL ${width} ${route} scrolls ${report.overflow}px sideways: ${report.wide.join(', ')}`);
}
}
await ctx.close();
console.log(`done ${width}`);
}
await browser.close();
console.log(bad ? `${bad} overflowing page/width pairs` : 'no horizontal overflow');
