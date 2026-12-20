// Capture parity screenshots of our build at the reference viewports.
// Usage: node scripts/capture-parity.mjs leaderboard search anime/one-piece
import { chromium } from 'playwright';
import { mkdirSync } from 'node:fs';

const BASE = process.env.BASE ?? 'http://localhost:12000';
const WIDTHS = [1440, 768, 390];
const routes = process.argv.slice(2);
if (!routes.length) {
  console.error('usage: node scripts/capture-parity.mjs <route> [route...]');
  process.exit(1);
}

mkdirSync('docs/parity', { recursive: true });
const browser = await chromium.launch();
for (const route of routes) {
  const slug = route.replace(/[/?=&]+/g, '-').replace(/^-|-$/g, '') || 'home';
  for (const width of WIDTHS) {
    const page = await browser.newPage({ viewport: { width, height: 1100 } });
    // `networkidle` never settles on pages that poll chat, so wait for the
    // document and then a fixed settle.
    await page.goto(`${BASE}/${route}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(1500);
    const file = `docs/parity/ours-${slug}-${width}.png`;
    await page.screenshot({ path: file });
    console.log(file);
    await page.close();
  }
}
await browser.close();
