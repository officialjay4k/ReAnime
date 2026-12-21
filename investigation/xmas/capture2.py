import asyncio, json
from playwright.async_api import async_playwright
BASE="https://reanime.cz"
async def state(pg):
    return await pg.evaluate("""()=>{const h=document.documentElement,xo=document.querySelector('.xo'),xs=document.querySelector('.xs');
      return {html:h.className, xo:xo?xo.className:null, xs:xs?xs.className:null,
        xoNodes:xo?xo.querySelectorAll('*').length:0,
        btn:(()=>{const b=document.querySelector('header button[aria-label*=Christmas]');return b?{aria:b.getAttribute('aria-label'),title:b.getAttribute('title')}:null})()}}""")
async def main():
    out={}
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        pg=await ctx.new_page()
        await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=60000); await pg.wait_for_timeout(2500)
        out["off_state"]=await state(pg)
        await pg.locator("header button[aria-label*='Christmas']").first.click()
        await pg.wait_for_timeout(1500)
        out["mid_state"]=await state(pg)
        out["xo_html"]=await pg.evaluate("()=>{const xo=document.querySelector('.xo');return xo?xo.outerHTML.replace(/\\s+/g,' '):null}")
        out["xo_vars"]=await pg.evaluate("""()=>{const xo=document.querySelector('.xo');if(!xo)return null;const s=getComputedStyle(xo);
          const ks=['--xo-w','--xo-h','--xo-ox','--xo-oy','--xo-cx','--xo-cy','--xo-hold','--xo-late','--xo-slow','--k','--xo-peak','--xo-frost','--xo-ice'];
          const o={};ks.forEach(k=>o[k]=s.getPropertyValue(k).trim());return o}""")
        out["xo_counts"]=await pg.evaluate("""()=>{const xo=document.querySelector('.xo');if(!xo)return null;
          const c={};xo.querySelectorAll('*').forEach(e=>{const k=(e.className||'').toString().split(' ')[0];if(k)c[k]=(c[k]||0)+1});return c}""")
        await pg.screenshot(path="shots/overlay_mid_1500.jpg", type="jpeg", quality=80)
        # steady
        await pg.wait_for_timeout(5000)
        out["steady_state"]=await state(pg)
        await pg.screenshot(path="shots/steady_on.jpg", type="jpeg", quality=80)
        # closing
        await pg.locator("header button[aria-label*='Christmas']").first.click()
        prev=0
        for t in [0,100,200,300,450,600,800,1000,1300,1700,2200]:
            await pg.wait_for_timeout(0 if t==0 else t-prev); prev=t
            out[f"close_{t}"]=await state(pg)
            await pg.screenshot(path=f"shots/close_{t:04d}.jpg", type="jpeg", quality=72)
        out["after_close"]=await state(pg)
        await ctx.close()
        # reload with cookie to see boot behaviour
        ctx2=await b.new_context(viewport={"width":1440,"height":900})
        await ctx2.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
        pg2=await ctx2.new_page()
        await pg2.goto(BASE+"/home", wait_until="domcontentloaded", timeout=60000)
        out["reload_immediate"]=await state(pg2)
        await pg2.wait_for_timeout(1200)
        out["reload_1200"]=await state(pg2)
        await pg2.wait_for_timeout(2000)
        out["reload_3200"]=await state(pg2)
        await pg2.screenshot(path="shots/reload_cookie_3200.jpg", type="jpeg", quality=80)
        await ctx2.close(); await b.close()
    json.dump(out,open("capture2.json","w"),indent=1)
    for k,v in out.items():
        if k.startswith("xo_"): print(k, str(v)[:300])
        else: print(k, json.dumps(v)[:300])
asyncio.run(main())
