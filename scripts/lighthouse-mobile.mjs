// Lighthouse, mobile emulation, signed out (the state a first visitor sees).
// Prints the four headline numbers plus the layout-shift sources when CLS is
// above the 0.1 "good" line.
import lighthouse from 'lighthouse';
import * as chromeLauncher from 'chrome-launcher';

const B = process.env.BASE_URL || 'http://127.0.0.1:12000';
const routes = process.argv.slice(2).length ? process.argv.slice(2) : ['/', '/home', '/search', '/anime/naruto-bjfend'];
const chrome = await chromeLauncher.launch({ chromeFlags: ['--headless=new', '--no-sandbox'] });
try {
  for (const route of routes) {
    const runner = await lighthouse(B + route, { port: chrome.port, output: 'json', logLevel: 'error' });
    const a = runner.lhr.audits;
    const score = (id) => Math.round((runner.lhr.categories[id]?.score ?? 0) * 100);
    console.log(
      `${route.padEnd(24)} perf=${score('performance')} a11y=${score('accessibility')} bp=${score('best-practices')} seo=${score('seo')} ` +
        `FCP=${Math.round(a['first-contentful-paint'].numericValue)}ms LCP=${Math.round(a['largest-contentful-paint'].numericValue)}ms ` +
        `TBT=${Math.round(a['total-blocking-time'].numericValue)}ms CLS=${(a['cumulative-layout-shift'].numericValue ?? 0).toFixed(3)}`
    );
    const shift = a['layout-shift-elements']?.details?.items ?? [];
    for (const item of shift.slice(0, 3)) {
      console.log(`   shift ${item.node?.selector ?? '?'} score=${item.score ?? '?'}`);
    }
  }
} finally {
  await chrome.kill();
}
