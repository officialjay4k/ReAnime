import { chromium } from 'playwright';
const base=process.env.BASE||'http://localhost:12001';
const b=await chromium.launch(); const p=await (await b.newContext()).newPage();
await p.goto(base+'/anime/attack-on-titan-p9y2p9',{waitUntil:'domcontentloaded'});
await p.waitForTimeout(2500);
const html=await p.evaluate(()=>document.querySelector('[aria-label="Notification settings for this anime"]')?.outerHTML?.replace(/\s+/g,' ').slice(0,260)??'NOT FOUND');
console.log(html);
await b.close();
