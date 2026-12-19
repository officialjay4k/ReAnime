import { chromium } from 'playwright';
const B='https://ch.4kun.top', V='?v='+Date.now();
const out=[];
const ok=(n,c,e='')=>out.push(`${c?'PASS':'FAIL'}  ${n}${e?'  '+e:''}`);
const b=await chromium.launch();
const ctx=await b.newContext({viewport:{width:1440,height:1000},serviceWorkers:'block'});
const p=await ctx.newPage();
const api=async(path,init={})=>p.evaluate(async([u,i])=>{const r=await fetch(u,{credentials:'include',...i});const t=await r.text();let j=null;try{j=JSON.parse(t)}catch{}return {s:r.status,j,t}},['/api/v1'+path,init]);
await p.goto(B+'/',{waitUntil:'networkidle'});
// home
const homeTxt=await p.locator('body').innerText();
ok('home renders', /anime/i.test(homeTxt) && (await p.locator('a[href*="/anime/"]').count())>5, `${(await p.locator('a[href*="/anime/"]').count())} anime links`);
// auth
const login=await api('/auth/login',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({identifier:'owner',password:'bztSuSQ0lrNL'})});
ok('login', login.s===200);
const me=await api('/user');
const keys=Object.keys(me.j?.user??me.j??{});
ok('user payload', me.s===200, keys.filter(k=>/xp|level|rank|shard|credit|coin/i.test(k)).join(',')||'no xp-ish keys');
const xp=await api('/user/xp'); ok('xp overview', xp.s===200, JSON.stringify(xp.j).slice(0,90));
const lb=await api('/leaderboard'); const lbr=lb.j?.leaderboard??lb.j?.data??[]; ok('leaderboard rows', lb.s===200 && lbr.length>=2, `${lbr.length} rows`);
// anime page + comments
await p.goto(B+'/anime/attack-on-titan-p9y2p9'+V,{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
const aTxt=await p.locator('body').innerText();
ok('anime page', /attack on titan/i.test(aTxt));
const c=await api('/anime/attack-on-titan-p9y2p9/comments'); ok('anime comments api', c.s===200, `count=${(c.j?.comments??c.j?.data??[]).length}`);
// watchlist
const wlAdd=await api('/watchlist',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({anime_id:'attack-on-titan-p9y2p9',status:'Watching'})});
const wlGet=await api('/watchlist'); const wlRows=wlGet.j?.watchlist??wlGet.j?.data??[];
ok('watchlist add+list', wlAdd.s===200 && wlRows.some(r=>r.anime_id==='attack-on-titan-p9y2p9'), `${wlRows.length} rows`);
// history / progress
const prog=await api('/watch/progress',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({anime_id:'attack-on-titan-p9y2p9',episode:1,position:120,duration:1440})});
const cont=await api('/watch/continue'); const contRows=cont.j?.continue??cont.j?.data??cont.j?.items??[];
ok('episode progress saved', prog.s===200, `continue rows=${contRows.length}`);
// profile + pfp
await p.goto(B+'/@owner'+V,{waitUntil:'networkidle'}); await p.waitForTimeout(1500);
const imgs=await p.locator('img').evaluateAll(els=>els.map(e=>e.getAttribute('src')).filter(Boolean));
ok('profile page + pfp', imgs.length>0 && imgs.some(s=>/avatar|pfp|\.png|\.webp|\.jpg/i.test(s)), `${imgs.length} images`);
const pTxt=await p.locator('body').innerText();
ok('profile shows xp/level', /(level|lv\.?\s*\d|xp)/i.test(pTxt));
// signout
await p.goto(B+'/',{waitUntil:'networkidle'});
const lo=await api('/auth/logout',{method:'POST'}); const after=await api('/user');
ok('signout', lo.s===200 && after.s===401, `logout ${lo.s} -> user ${after.s}`);
// signup
const uname='qa-ui-'+Math.random().toString(36).slice(2,7);
const su=await api('/auth/register',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({username:uname,email:uname+'@example.com',password:'QaTest12345'})});
ok('signup', su.s===200||su.s===201, `${uname} -> ${su.s}`);
console.log(out.join('\n'));
await b.close();
