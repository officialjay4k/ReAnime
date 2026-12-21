import asyncio, json
from playwright.async_api import async_playwright
BASE="https://reanime.cz"
FRAMES=[0,80,160,240,320,420,520,650,800,950,1100,1250,1400,1550,1700,1850,2000,2200,2400,2600,2800,3000,3300,3600]
async def snap(pg, tag, t):
    await pg.screenshot(path=f"shots/anim_{tag}_{t:04d}.jpg", type="jpeg", quality=72)
    return await pg.evaluate("""()=>{
      const h=document.documentElement, xo=document.querySelector('.xo'), xs=document.querySelector('.xs');
      const xr=document.querySelector('.xo-run'), xc=document.querySelector('.xo-clip-on'), xn=document.querySelector('.xo-clip-near');
      return {html:h.className, style:h.getAttribute('data-xmas-style'),
        xo: xo?xo.className:null, run:!!xr, clipOn:!!xc, clipNear:!!xn,
        xoNodes: xo?xo.querySelectorAll('*').length:0,
        xs: xs?xs.className:null, xsNodes: xs?xs.querySelectorAll('*').length:0,
        caption: xo?(xo.querySelector('.xo-caption')?.innerText||null):null}
    }""")
async def main():
    out={}
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        pg=await ctx.new_page()
        await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=60000)
        await pg.wait_for_timeout(3000)
        out["before"]=await snap(pg,"before",0)
        # click the Christmas toggle
        btn=pg.locator("header button[aria-label*='Christmas']").first
        out["button"]=await pg.evaluate("""()=>{const b=document.querySelector('header button[aria-label*=Christmas]');
          return b?{aria:b.getAttribute('aria-label'),title:b.getAttribute('title'),text:b.innerText.trim(),cls:b.className.slice(0,80)}:null}""")
        await btn.click()
        t=0
        for t in FRAMES:
            if t: await pg.wait_for_timeout(t-(0 if t==0 else 0) if False else 0)
            await pg.wait_for_timeout(0 if t==0 else (FRAMES[FRAMES.index(t)]-FRAMES[FRAMES.index(t)-1]))
            out[f"on_{t}"]=await snap(pg,"on",t)
        out["xo_html"]=await pg.evaluate("""()=>{const xo=document.querySelector('.xo');return xo?xo.outerHTML.replace(/\\s+/g,' ').slice(0,6000):null}""")
        out["xo_vars"]=await pg.evaluate("""()=>{const xo=document.querySelector('.xo');if(!xo)return null;const s=getComputedStyle(xo);
          const keys=['--xo-w','--xo-h','--xo-ox','--xo-oy','--xo-cx','--xo-cy','--xo-hold','--xo-late','--xo-slow','--k','--xo-peak'];
          const o={};keys.forEach(k=>o[k]=s.getPropertyValue(k).trim());return o}""")
        out["xs_html"]=await pg.evaluate("""()=>{const xs=document.querySelector('.xs');return xs?xs.outerHTML.replace(/\\s+/g,' ').slice(0,3000):null}""")
        # toggle off
        await pg.wait_for_timeout(1500)
        btn2=pg.locator("header button[aria-label*='Christmas']").first
        await btn2.click()
        prev=0
        for t in [0,120,240,360,500,700,900,1200,1600]:
            await pg.wait_for_timeout(0 if t==0 else t-prev); prev=t
            out[f"off_{t}"]=await snap(pg,"off",t)
        await ctx.close()
        await b.close()
    json.dump(out,open("anim.json","w"),indent=1)
    for k in ["before","button","on_0","on_160","on_520","on_1100","on_1700","on_2400","on_3300","off_0","off_360","off_900"]:
        print(k, json.dumps(out.get(k))[:260])
    print("xo_vars:",json.dumps(out.get("xo_vars")))
asyncio.run(main())
