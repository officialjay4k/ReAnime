/**
 * Screenshots and console report for a running deployment, signed out.
 *
 *   node scripts/qa-live-shots.mjs [base] [outDir]
 *
 * The signed-in half of the site cannot be reached without an account, so this
 * covers what a visitor sees: every public route at desktop and phone widths,
 * with the console errors and failed requests each one raises. It writes the
 * images and a markdown report, and exits non-zero when a page logged an error,
 * so a run can gate a release.
 */
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const BASE = process.argv[2] ?? 'https://ch.4kun.top';
const OUT = process.argv[3] ?? 'docs/parity/live';
const ROUTES = [
        ['home', '/home'],
        ['landing', '/'],
        ['search', '/search?q=naruto'],
        ['anime', '/anime/naruto-bjfend'],
        ['watch', '/watch/naruto-bjfend'],
        ['schedule', '/schedule'],
        ['news', '/news'],
        ['community', '/community'],
        ['shop', '/shop'],
        ['leaderboard', '/leaderboard'],
        ['xp', '/xp'],
        ['watch2gether', '/watch2gether'],
        ['signin', '/login']
];
const WIDTHS = [
        ['desktop', 1440, 900],
        ['phone', 390, 844]
];

mkdirSync(OUT, { recursive: true });
const browser = await chromium.launch();
const report = [`# Live sweep`, '', `Base ${BASE}`, ''];
let failures = 0;

for (const [wName, width, height] of WIDTHS) {
        const ctx = await browser.newContext({ viewport: { width, height } });
        for (const [name, path] of ROUTES) {
                const page = await ctx.newPage();
                const errors = [];
                const badRequests = [];
                page.on('console', (m) => {
                        if (m.type() === 'error' && !/401|403/.test(m.text())) errors.push(m.text().slice(0, 160));
                });
                page.on('pageerror', (e) => errors.push('pageerror: ' + e.message.slice(0, 160)));
                page.on('response', (r) => {
                        if (r.status() >= 500) badRequests.push(`${r.status()} ${r.url().slice(0, 90)}`);
                });
                let status = 'error';
                try {
                        const res = await page.goto(BASE + path, { waitUntil: 'networkidle', timeout: 60000 });
                        status = String(res?.status() ?? '?');
                        await page.waitForTimeout(800);
                        await page.screenshot({ path: `${OUT}/${name}-${wName}.png` });
                } catch (e) {
                        errors.push('navigation: ' + e.message.slice(0, 120));
                }
                const empty = await page
                        .evaluate(() => {
                                const main = document.querySelector('main') ?? document.body;
                                return main.innerText.trim().length < 40;
                        })
                        .catch(() => true);
                if (errors.length || badRequests.length || status !== '200' || empty) failures++;
                report.push(
                        `## ${name} (${wName} ${width}px) — ${status}${empty ? ' — blank' : ''}`,
                        ...errors.map((e) => `- console: ${e}`),
                        ...badRequests.map((e) => `- request: ${e}`),
                        ''
                );
                await page.close();
        }
        await ctx.close();
}
await browser.close();
writeFileSync(`${OUT}/report.md`, report.join('\n'));
console.log(report.join('\n'));
process.exit(failures ? 1 : 0);
