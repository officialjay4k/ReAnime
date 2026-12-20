// LCP under Lighthouse's mobile profile (1.6 Mbps, 150 ms RTT, 4x CPU), with the
// hero carousel paused. The carousel advances every 6 s, and every slide that
// fades in is a new LCP candidate, so Lighthouse's number for /home measures the
// last slide rather than the first paint. Pausing it measures the page.
import { chromium } from 'playwright';

const B = process.env.BASE_URL || 'http://127.0.0.1:12000';
const route = process.argv[2] || '/home';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 412, height: 823 }, isMobile: true, hasTouch: true });
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
await cdp.send('Network.enable');
await cdp.send('Network.emulateNetworkConditions', {
  offline: false,
  latency: 150,
  downloadThroughput: (1.6 * 1024 * 1024) / 8,
  uploadThroughput: (750 * 1024) / 8
});
await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 });
await page.addInitScript(() => {
  window.__lcp = [];
  new PerformanceObserver((l) => {
    for (const e of l.getEntries()) window.__lcp.push({ t: Math.round(e.startTime), size: e.size, url: e.url ? e.url.slice(-50) : null });
  }).observe({ type: 'largest-contentful-paint', buffered: true });
});
await page.goto(B + route, { waitUntil: 'commit' });
await page.mouse.move(200, 200); // hover the hero: the carousel pauses
await page.waitForTimeout(20000);
const out = await page.evaluate(() => ({
  lcp: window.__lcp,
  paints: performance.getEntriesByType('paint').map((e) => [e.name, Math.round(e.startTime)]),
  ready: document.readyState
}));
const last = out.lcp[out.lcp.length - 1] ?? { t: 0 };
console.log(
  `${route} LCP=${last.t}ms size=${last.size ?? 0} last=${last.url ?? '(text)'} candidates=${out.lcp.length} paints=${JSON.stringify(out.paints)} ready=${out.ready}`
);
await browser.close();
