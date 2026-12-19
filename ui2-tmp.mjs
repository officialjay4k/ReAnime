import { chromium } from 'playwright';
const B='https://ch.4kun.top';
const out=[]; const ok=(n,c,e='')=>out.push(`${c?'PASS':'FAIL'}  ${n}${e?'  '+e:''}`);
const b=await chromium.launch(); const p=await (await b.newContext({serviceWorkers:'block'})).newPage();
const api=async(path,init={})=>p.evaluate(async([u,i])=>{const r=await fetch(u,{credentials:'include',...i});const t=await r.text();let j=null;try{j=JSON.parse(t)}catch{}return {s:r.status,j}},['/api/v1'+path,init]);
await p.goto(B+'/?v='+Date.now(),{waitUntil:'networkidle'});
await api('/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({identifier:'owner',password:'bztSuSQ0lrNL'})});
// catalog at /home
await p.goto(B+'/home?v='+Date.now(),{waitUntil:'networkidle'}); await p.waitForTimeout(2500);
const links=await p.locator('a[href*="/anime/"]').count();
ok('/home catalog links', links>5, `${links} links`);
// progress with the real field names
const pr=await api('/watch/progress',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({animeId:'attack-on-titan-p9y2p9',episodeId:'1',position:120,duration:1440,episodeNumber:1})});
const cont=await api('/watch/continue'); const rows=cont.j?.data??[];
ok('episode progress round-trip', pr.s===200 && rows.length>0, `continue rows=${rows.length}`);
// anime comment round-trip
const post=await api('/anime/comment',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({targetType:'anime',targetId:'attack-on-titan-p9y2p9',body:'qa-ui comment'})});
const list=await api('/anime/attack-on-titan-p9y2p9/comments'); const cs=list.j?.comments??[];
const mine=cs.find(c=>/qa-ui comment/.test(c.body??''));
ok('anime comment round-trip', post.s===200 && !!mine, `id=${mine?.id??'-'}`);
if (mine) { const d=await api('/anime/comment/'+mine.id,{method:'DELETE'}); ok('comment delete', d.s===200, String(d.s)); }
// signup at the real path
const u='qa-ui-'+Math.random().toString(36).slice(2,7);
const su=await api('/auth/signup',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:u,email:u+'@example.com',password:'QaTest12345'})});
const who=await api('/user');
ok('signup', (su.s===200||su.s===201) && who.s===200, `${u} -> ${su.s}`);
const lo=await api('/auth/logout',{method:'POST'}); const anon=await api('/user');
ok('signout after signup', lo.s===200 && anon.s===401, `user ${anon.s}`);
console.log(out.join('\n'));
await b.close();
