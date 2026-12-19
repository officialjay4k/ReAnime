import { chromium } from 'playwright';
const B='https://ch.4kun.top';
const b=await chromium.launch(); const p=await (await b.newContext({serviceWorkers:'block'})).newPage();
for (const [path,needle] of [['/community',''],['/leaderboard',''],['/@J5rdyn',''],['/home','']]) {
  await p.goto(B+path+'?v='+Date.now(),{waitUntil:'networkidle'}); await p.waitForTimeout(1800);
  const t=(await p.locator('body').innerText()).replace(/\s+/g,' ');
  console.log(path, '| status ok |', /testing testing/i.test(t)?'post visible':(/Open slot|leaderboard|rank/i.test(t)?'rank view':(/anime/i.test(t)?'catalog':'rendered')), '|', t.length, 'chars');
}
await b.close();
