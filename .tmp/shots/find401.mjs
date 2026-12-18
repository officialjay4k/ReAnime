import { chromium } from 'playwright';
const b = await chromium.launch();
const p = await (await b.newContext()).newPage();
p.on('response', (r) => { if (r.status() === 401) console.log('401', r.request().method(), r.url()); });
await p.goto('http://localhost:12000/', { waitUntil: 'networkidle' });
await p.waitForTimeout(1000);
await b.close();
