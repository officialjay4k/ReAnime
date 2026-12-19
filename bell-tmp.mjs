import { chromium } from 'playwright';
const base=process.env.BASE||'https://ch.4kun.top';
const b=await chromium.launch(); const p=await (await b.newContext({viewport:{width:1440,height:1100}})).newPage();
await p.goto(base+'/',{waitUntil:'networkidle'});
await p.evaluate(async()=>fetch('/api/v1/auth/login',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({identifier:'owner',password:'bztSuSQ0lrNL'})}));
await p.goto(base+'/anime/attack-on-titan-p9y2p9',{waitUntil:'networkidle'}); await p.waitForTimeout(2000);
const api=await p.evaluate(async()=>({get:(await (await fetch('/api/v1/user/anime-notify?anime_id=attack-on-titan-p9y2p9',{credentials:'include'})).json()).mode,
 post:(await (await fetch('/api/v1/user/anime-notify',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({anime_id:'attack-on-titan-p9y2p9',mode:'new'})})).json()).mode}));
console.log('api get/post:',JSON.stringify(api));
const expanded=await p.locator('button[aria-label="Notification settings for this anime"]').getAttribute('aria-expanded');
await p.locator('button[aria-label="Notification settings for this anime"]').click(); await p.waitForTimeout(800);
const after=await p.locator('button[aria-label="Notification settings for this anime"]').getAttribute('aria-expanded');
const txt=(await p.locator('body').innerText()).replace(/\s+/g,' ');
console.log('aria-expanded:',expanded,'->',after,'| menu text present:',/notify me about/i.test(txt));
await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1800);
await p.locator('button[aria-label="Notification settings for this anime"]').click(); await p.waitForTimeout(800);
console.log('persisted check:', /new episodes ✓/i.test((await p.locator('body').innerText()).replace(/\s+/g,' '))?'yes':'no');
await b.close();
