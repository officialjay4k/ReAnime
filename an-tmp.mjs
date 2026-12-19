import { chromium } from 'playwright';
const base='https://ch.4kun.top', slug='/anime/attack-on-titan-p9y2p9';
const b=await chromium.launch(); const p=await (await b.newContext({viewport:{width:1440,height:1100}})).newPage();
const calls=[]; p.on('response',r=>{const u=r.url(); if(u.includes('/api/')&&!/count|unread|radio|chat/.test(u)) calls.push(r.status()+' '+r.request().method()+' '+u.replace(base,''));});
await p.goto(base+'/',{waitUntil:'networkidle'});
await p.evaluate(async()=>fetch('/api/v1/auth/login',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({identifier:'owner',password:'bztSuSQ0lrNL'})}));
await p.goto(base+slug,{waitUntil:'networkidle'}); await p.waitForTimeout(1200);

// notification bell
calls.length=0;
await p.getByRole('button',{name:/notification settings/i}).click().catch(e=>console.log('bell click failed'));
await p.waitForTimeout(1200);
const panel=await p.evaluate(()=>{const d=document.querySelector('[role=dialog]');return d?d.innerText.replace(/\s+/g,' ').slice(0,220):'no dialog';});
console.log('bell panel:',panel);
const toggles=await p.locator('[role=dialog] button, [role=dialog] input[type=checkbox]').count();
console.log('bell controls:',toggles);
const save=p.locator('[role=dialog] button').filter({hasText:/save|done|ok|enable|notify/i}).first();
if(await save.count()){ await save.click(); await p.waitForTimeout(1200); console.log('bell save clicked'); }
console.log('bell calls:',JSON.stringify(calls.slice(-4)));

// add to list
calls.length=0;
await p.getByRole('button',{name:/add to list/i}).first().click().catch(e=>console.log('list click failed'));
await p.waitForTimeout(1000);
const menu=await p.evaluate(()=>[...document.querySelectorAll('[role=menu] button, [role=menu] [role=menuitem], [role=dialog] button')].map(e=>e.innerText.trim()).filter(Boolean).slice(0,12));
console.log('list menu:',JSON.stringify(menu));
const watching=p.locator('[role=menu] button, [role=dialog] button').filter({hasText:/watching|plan to watch|completed/i}).first();
if(await watching.count()){ await watching.click(); await p.waitForTimeout(1500); console.log('picked:',await watching.innerText().catch(()=>'-')); }
console.log('list calls:',JSON.stringify(calls.slice(-4)));
await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1500);
const state=await p.evaluate(()=>{const t=document.body.innerText;return /watching|plan to watch|on hold/i.test(t)?t.match(/(watching|plan to watch|on hold)/i)[0]:'not shown';});
console.log('after reload shows:',state);
const wl=await p.evaluate(async()=>{const r=await fetch('/api/v1/user/watchlist',{credentials:'include'});return r.status+' '+ (await r.text()).slice(0,140);});
console.log('watchlist api:',wl);
await b.close();
