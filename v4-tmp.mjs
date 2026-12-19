import { chromium } from 'playwright';
const B='https://ch.4kun.top';
const b=await chromium.launch(); const p=await (await b.newContext({serviceWorkers:'block'})).newPage();
const api=async(path,init={})=>p.evaluate(async([u,i])=>{const r=await fetch(u,{credentials:'include',...i});const t=await r.text();let j=null;try{j=JSON.parse(t)}catch{}return {s:r.status,j}},['/api/v1'+path,init]);
await p.goto(B+'/?v='+Date.now(),{waitUntil:'networkidle'});
await api('/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({identifier:'owner',password:'bztSuSQ0lrNL'})});
// 1. delete the leftover qa comment
const list=await api('/anime/attack-on-titan-p9y2p9/comments');
const mine=(list.j?.comments??[]).filter(c=>/qa-ui comment/.test(c.body??''));
let del='none';
for (const c of mine) { const d=await api('/anime/comment/'+c.id,{method:'DELETE'}); del=`${d.s} for ${c.id}`; }
console.log('comment delete:', del);
// 2. full signup with proof-of-work
const ch=await api('/auth/human'); const chal=ch.j?.challenge, diff=ch.j?.difficulty??3;
const { createHash } = await import('node:crypto');
let nonce=0; while(!createHash('sha256').update(`${chal}:${nonce}`).digest('hex').startsWith('0'.repeat(diff))) nonce++;
const ver=await api('/auth/human',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({challenge:chal,nonce:String(nonce)})});
const u='qa-su-'+Math.random().toString(36).slice(2,6);
const su=await api('/auth/signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u,email:u+'@example.com',password:'QaTest12345',human:{challenge:chal,token:ver.j?.token}})});
const who=await api('/user');
console.log('human verify:', ver.s, '| signup:', su.s, su.j?.message??'', '| session user:', who.s===200?(who.j?.user?.username??who.j?.username??'yes'):who.s);
const lo=await api('/auth/logout',{method:'POST'}); const anon=await api('/user');
console.log('logout:', lo.s, '| after:', anon.s);
await b.close();
