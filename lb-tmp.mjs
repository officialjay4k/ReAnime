import { chromium } from 'playwright';
const base='https://ch.4kun.top';
const b=await chromium.launch();
for (const w of [390,768,1440]) {
  const p=await (await b.newContext({viewport:{width:w,height:w<800?900:1000},serviceWorkers:'block'})).newPage();
  await p.goto(base+'/leaderboard?v='+Date.now(),{waitUntil:'networkidle'});
  await p.waitForTimeout(2500);
  const txt=(await p.locator('body').innerText()).replace(/\s+/g,' ');
  console.log(w, '| open slots:', (txt.match(/Open slot/gi)||[]).length,
    '| contenders msg:', /Ranks 4–10 are open/i.test(txt),
    '| users:', (txt.match(/J5rdyn|owner/gi)||[]).length,
    '| overflowX:', await p.evaluate(()=>document.documentElement.scrollWidth>window.innerWidth+1));
  await p.screenshot({path:`docs/parity/prod-leaderboard-${w}.png`, fullPage:true});
  await p.close();
}
await b.close();
