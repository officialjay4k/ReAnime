import { chromium } from 'playwright';
const base='https://ch.4kun.top';
const b=await chromium.launch(); const ctx=await b.newContext({viewport:{width:1440,height:1000}}); const p=await ctx.newPage();
const errs=[]; p.on('pageerror',e=>errs.push(String(e).slice(0,90)));
await p.goto(base+'/',{waitUntil:'networkidle'});
await p.evaluate(async()=>fetch('/api/v1/auth/login',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({identifier:'owner',password:'bztSuSQ0lrNL'})}));
console.log('signed in:', await p.evaluate(async()=>(await fetch('/api/v1/user',{credentials:'include'})).status));

// sign out through the menu
await p.goto(base+'/home',{waitUntil:'networkidle'});
await p.getByRole('button',{name:/user menu/i}).click().catch(()=>{});
await p.waitForTimeout(800);
const menuText=(await p.locator('body').innerText()).includes('Sign Out');
const btn=p.getByRole('button',{name:/sign out/i}).first();
const has=await btn.count();
if(has) await btn.click();
await p.waitForTimeout(1500);
console.log('menu had Sign Out:',menuText,'| clicked:',!!has,'| user after:',await p.evaluate(async()=>(await fetch('/api/v1/user',{credentials:'include'})).status));

// news
await p.evaluate(async()=>fetch('/api/v1/auth/login',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({identifier:'owner',password:'bztSuSQ0lrNL'})}));
const counts=[];
for(let i=0;i<3;i++){
  await p.goto(base+'/news',{waitUntil:'networkidle'});
  await p.waitForTimeout(1200);
  counts.push(await p.evaluate(()=>({cards:document.querySelectorAll('a[href*="/news/"]').length, text:document.body.innerText.length})));
}
console.log('news loads:',JSON.stringify(counts));
const first=await p.evaluate(()=>document.querySelector('a[href*="/news/"]')?.getAttribute('href'));
console.log('first article:',first);
await p.goto(base+first,{waitUntil:'networkidle'});
await p.waitForTimeout(1200);
const bodyLen=await p.evaluate(()=>document.body.innerText.length);
const ta=p.locator('main textarea, textarea').first();
const taCount=await ta.count();
console.log('article text len:',bodyLen,'| comment box:',taCount);
if(taCount){ await ta.fill('qa news comment'); const send=p.getByRole('button',{name:/post|send|comment/i}).first(); if(await send.count()) await send.click(); await p.waitForTimeout(1500); }
await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1200);
console.log('comment visible after reload:',(await p.locator('body').innerText()).includes('qa news comment'));
console.log('page errors:',errs.slice(0,3));
await b.close();
