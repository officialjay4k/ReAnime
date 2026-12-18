/**
 * Mirrors the public profile cards of the top-ranked members.
 *
 * The profile API needs a session, but `/@handle` renders for everyone, so the
 * fields are read off the page: level, XP pair, join date, friend count,
 * watchlist counters and the privacy flag.
 * Run with `node scripts/sync-users.mjs`.
 */
import { readFile, writeFile } from 'node:fs/promises';
import { chromium } from 'playwright';

const board = JSON.parse(await readFile('data/leaderboard.json', 'utf8'));
const entries = (board.week?.ranking?.entries ?? []).slice(0, 10);
const handles = entries.map((u) => u.username);
const names = new Map(entries.map((u) => [String(u.username).toLowerCase(), u.name ?? '']));

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1440, height: 1200 } });
const users = {};

for (const handle of handles) {
await page.goto(`https://reanime.cz/@${encodeURIComponent(handle)}`, { waitUntil: 'networkidle' });
await page.waitForTimeout(2500);
const text = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' '));
const num = (value) => Number(String(value ?? '').replace(/[^\d]/g, ''));
const xp = text.match(/([\d,]+)\s*\/\s*([\d,]+)\s*XP/);
const level = text.match(/LEVEL\s+(\d+)/i);
const joined = text.match(/Joined\s+([A-Z][a-z]+\s+\d{1,2},\s*\d{4})/);
const friends = text.match(/(\d+)\s+friends?/i);
const completed = text.match(/([\d,]+)\s*COMPLETED/i);
const watching = text.match(/([\d,]+)\s*WATCHING/i);
const planning = text.match(/([\d,]+)\s*PLANNING/i);
const avatar = await page.evaluate(() => {
const img = document.querySelector('img[src*="anicdn"], img[src*="uploads"]');
return img?.getAttribute('src') ?? '';
});
users[handle.toLowerCase()] = {
username: handle,
		displayName: names.get(handle.toLowerCase()) ?? '',
pfp: avatar,
level: level ? Number(level[1]) : 0,
xp: xp ? num(xp[1]) : 0,
xpMax: xp ? num(xp[2]) : 0,
joined: joined ? joined[1] : '',
friends: friends ? num(friends[1]) : 0,
counts: {
completed: completed ? num(completed[1]) : 0,
watching: watching ? num(watching[1]) : 0,
planning: planning ? num(planning[1]) : 0
},
private: /private watchlist/i.test(text)
};
}

await browser.close();
await writeFile('data/users.json', JSON.stringify(users));
console.log(`mirrored ${Object.keys(users).length} profiles`);
for (const [handle, u] of Object.entries(users))
console.log(` - ${handle} lvl ${u.level} ${u.xp}/${u.xpMax} ${u.counts.completed}/${u.counts.watching}/${u.counts.planning} private=${u.private}`);
