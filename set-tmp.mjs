import { chromium } from 'playwright';
const base='https://ch.4kun.top';
const b=await chromium.launch(); const p=await (await b.newContext({viewport:{width:1440,height:1200}})).newPage();
let log=[]; p.on('response',r=>{const u=r.url(); if(u.includes('/api/v1/')&&['POST','PATCH','PUT','DELETE'].includes(r.request().method())) log.push(r.status()+' '+r.request().method()+' '+u.replace(base,'').split('?')[0]);});
await p.goto(base+'/',{waitUntil:'networkidle'});
await p.evaluate(async()=>fetch('/api/v1/auth/login',{method:'POST',credentials:'include',headers:{'content-type':'application/json'},body:JSON.stringify({identifier:'owner',password:'bztSuSQ0lrNL'})}));
await p.goto(base+'/profile/security',{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
const toggles=await p.locator('button[aria-label^="Toggle"]').all();
console.log('toggles found:',toggles.length);
for(const t of toggles){
  const label=await t.getAttribute('aria-label');
  const before=await t.getAttribute('aria-checked');
  log=[];
  await t.click({timeout:4000}).catch(()=>{});
  await p.waitForTimeout(900);
  console.log(`${label} [${before}] -> ${log.length?log.join(','):'NO CALL'}`);
}
// text fields
log=[];
const bio=p.locator('#edit-bio');
if(await bio.count()){ await bio.fill('qa settings probe'); }
const save=p.locator('button').filter({hasText:/save changes/i}).first();
if(await save.count()){ await save.click(); await p.waitForTimeout(1500); }
console.log('save changes ->', log.length?log.join(','):'NO CALL');
await p.reload({waitUntil:'networkidle'}); await p.waitForTimeout(1200);
console.log('bio persisted:', (await p.locator('#edit-bio').inputValue().catch(()=>'')).slice(0,30));
await b.close();
