import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext({ viewport: { width: 1440, height: 900 } })).newPage();
await p.goto('http://localhost:12000/community', { waitUntil: 'networkidle' });
await p.addScriptTag({ url: 'https://cdn.jsdelivr.net/npm/axe-core@4.10.2/axe.min.js' });
const res = await p.evaluate(async () => {
  const out = await window.axe.run(document);
  return out.violations.filter(v => v.id === 'nested-interactive').map(v => v.nodes.map(n => ({ target: n.target, html: n.html.slice(0, 200), sum: n.failureSummary?.slice(0, 160) })));
});
console.log(JSON.stringify(res, null, 1));
await b.close();
