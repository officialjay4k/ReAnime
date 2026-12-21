// Capture a reference page from reanime.cz as a signed-in visitor.
//
//   LU=... LP=... node scripts/ref-capture.mjs @J5rdyn profile
//
// Writes, under docs/reanime-notes/extract-<date>/<slug>/:
//   ref-<width>.png   screenshots at 390, 768, 1440 and 1920
//   boxes-<width>.json  geometry of every interesting element
//   page.html         the served document
//   css.json          matched rules for the classes it uses
//
// Credentials come from the environment only; the login body is never written.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';

const SITE = process.env.SITE ?? 'https://reanime.cz';
const route = process.argv[2];
const slug = process.argv[3] ?? 'page';
if (!route) {
        console.error('usage: LU=... LP=... node scripts/ref-capture.mjs <route> [slug]');
        process.exit(1);
}

const date = new Date().toISOString().slice(0, 10);
const dir = `docs/reanime-notes/extract-${date}/${slug}`;
mkdirSync(dir, { recursive: true });

const WIDTHS = [390, 768, 1440, 1920];
const browser = await chromium.launch();
const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });

// Sign in through the auth API, then carry the cookie the site sets.
const page = await context.newPage();
await page.goto(`${SITE}/`, { waitUntil: 'domcontentloaded' });
const login = await page.evaluate(
        async ([identifier, password]) => {
                const res = await fetch('/api/v1/auth/login', {
                        method: 'POST',
                        headers: { 'content-type': 'application/json', accept: 'application/json' },
                        credentials: 'include',
                        body: JSON.stringify({ identifier, password })
                });
                return res.status;
        },
        [process.env.LU, process.env.LP]
);
console.log('login status', login);

for (const width of WIDTHS) {
        const view = await context.newPage();
        await view.setViewportSize({ width, height: width >= 1440 ? 1000 : 1100 });
        await view.goto(`${SITE}${route}`, { waitUntil: 'domcontentloaded' });
        await view.waitForTimeout(2500);
        await view.screenshot({ path: `${dir}/ref-${width}.png`, fullPage: width >= 1440 });

        const boxes = await view.evaluate(() => {
                const pick = (el) => {
                        const r = el.getBoundingClientRect();
                        const cs = getComputedStyle(el);
                        return {
                                tag: el.tagName.toLowerCase(),
                                cls: el.className?.toString().slice(0, 200),
                                text: (el.textContent ?? '').trim().slice(0, 90),
                                x: Math.round(r.x),
                                y: Math.round(r.y + scrollY),
                                w: Math.round(r.width),
                                h: Math.round(r.height),
                                font: cs.fontSize,
                                weight: cs.fontWeight,
                                colour: cs.color,
                                bg: cs.backgroundColor,
                                radius: cs.borderRadius,
                                gap: cs.gap,
                                pad: cs.padding
                        };
                };
                const sel = [
                        'main',
                        'h1',
                        'h2',
                        'h3',
                        'img',
                        'button',
                        'a',
                        '[class*="grid"]',
                        '[class*="aspect"]',
                        '[class*="rounded"]'
                ].join(',');
                return [...document.querySelectorAll(sel)].slice(0, 400).map(pick);
        });
        writeFileSync(`${dir}/boxes-${width}.json`, JSON.stringify(boxes, null, 1));

        if (width === 1440) {
                writeFileSync(`${dir}/page.html`, await view.content());
                const css = await view.evaluate(() => {
                        const classes = new Set();
                        for (const el of document.querySelectorAll('[class]')) {
                                for (const name of String(el.className).split(/\s+/)) {
                                        if (name && !name.startsWith('svelte-')) classes.add(name);
                                }
                        }
                        const out = [];
                        for (const sheet of document.styleSheets) {
                                let rules;
                                try {
                                        rules = sheet.cssRules;
                                } catch {
                                        continue;
                                }
                                for (const rule of rules) {
                                        const text = rule.cssText ?? '';
                                        if ([...classes].some((name) => text.includes(`.${name}`))) {
                                                out.push(text);
                                        }
                                }
                        }
                        return out;
                });
                writeFileSync(`${dir}/css.json`, JSON.stringify(css, null, 1));
        }
        console.log('captured', width);
        await view.close();
}

await browser.close();
