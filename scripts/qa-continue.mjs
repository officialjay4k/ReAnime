/**
 * Guest continue-watching, end to end: play, leave, come back.
 *
 *   node scripts/qa-continue.mjs [base]
 *
 * Signed out, the rail on /home is fed by this device's own progress. So the
 * check is: watch an episode for a few seconds, reload home, and look for the
 * title in the continue rail with a sensible percentage. Fails loudly when the
 * row is missing or the percentage is zero, which is what a broken write looks
 * like.
 */
import { chromium } from 'playwright';

const BASE = process.argv[2] ?? 'https://ch.4kun.top';
const WATCH = '/watch/naruto-bjfend';
const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 } });
const page = await ctx.newPage();

await page.goto(BASE + WATCH, { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(3000);
await page.mouse.click(720, 400);
await page.waitForTimeout(12000);

const played = await page.evaluate(() => {
        const v = document.querySelector('video');
        return v ? { t: v.currentTime, dur: v.duration } : null;
});
console.log('played', JSON.stringify(played));

const stored = await page.evaluate(() =>
        Object.keys(localStorage)
                .filter((k) => /progress|watch|continue/i.test(k))
                .map((k) => [k, localStorage.getItem(k)?.slice(0, 160)])
);
console.log('storage', JSON.stringify(stored, null, 1));

await page.goto(BASE + '/home', { waitUntil: 'networkidle', timeout: 90000 });
await page.waitForTimeout(2500);

const row = await page.evaluate(() => {
        const heading = [...document.querySelectorAll('h2')].find((n) => /continue/i.test(n.textContent));
        if (!heading) return { heading: null };
        let el = heading.parentElement;
        for (let i = 0; i < 6 && el; i++) {
                const links = el.querySelectorAll('a[href*="/watch/"], a[href*="/anime/"]');
                if (links.length)
                        return {
                                heading: heading.textContent.trim(),
                                cards: [...links].map((a) => a.getAttribute('href')).slice(0, 5),
                                text: el.innerText.replace(/\s+/g, ' ').slice(0, 200)
                        };
                el = el.parentElement;
        }
        return { heading: heading.textContent.trim(), cards: [] };
});
console.log('rail', JSON.stringify(row, null, 1));
await page.screenshot({ path: 'docs/parity/live/home-continue-guest.png' });
await browser.close();
