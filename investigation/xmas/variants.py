import asyncio, json
from playwright.async_api import async_playwright
BASE="https://reanime.cz"
async def main():
    out={}
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # slider mapping
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        await ctx.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
        pg=await ctx.new_page(); await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(3500)
        await pg.locator("header button[aria-label*='Christmas']").first.click(); await pg.wait_for_timeout(800)
        sl=pg.locator("input[type=range]").first
        out["slider"]={}
        for v in ["0","10","30","50","70","100"]:
            await sl.fill(v); await pg.wait_for_timeout(900)
            out["slider"][v]=await pg.evaluate("""()=>{const xs=document.querySelector('.xs');const s=xs?getComputedStyle(xs):null;
              const inp=document.querySelector('input[type=range]');
              return {input:inp&&inp.value,peak:s&&s.getPropertyValue('--xs-peak'),len:s&&s.getPropertyValue('--xs-len'),
                cls:xs&&xs.className,display:s&&s.display,opacity:s&&s.opacity}}""")
            await pg.screenshot(path=f"shots/slider_{v}.jpg", type="jpeg", quality=76)
        # snow visibility at 2s vs 5s vs 9s vs 13s
        await sl.fill("70"); await pg.wait_for_timeout(500)
        await pg.keyboard.press("Escape")
        vis={}
        for t in [1,3,6,9,11,13,16]:
            await pg.wait_for_timeout(t*1000 - (0 if t==1 else 0) if False else 0)
            await pg.wait_for_timeout(0)
        # simpler: sample once per second
        for i in range(16):
            await pg.wait_for_timeout(1000)
            vis[i+1]=await pg.evaluate("""()=>{const xs=document.querySelector('.xs');if(!xs)return null;const s=getComputedStyle(xs);
              return {cls:xs.className,display:s.display,opacity:s.opacity}}""")
        out["visibility"]=vis
        await ctx.close()
        # style=none
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        pg=await ctx.new_page()
        await pg.goto(BASE+"/home?xmas_style=none", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(2500)
        out["none_off"]=await pg.evaluate("()=>({style:document.documentElement.getAttribute('data-xmas-style'),ls:localStorage.getItem('project_r_xmas_style'),html:document.documentElement.className})")
        await pg.locator("header button[aria-label*='Christmas']").first.click(); await pg.wait_for_timeout(4000)
        out["none_on"]=await pg.evaluate("""()=>{const xs=document.querySelector('.xs');return {style:document.documentElement.getAttribute('data-xmas-style'),
          html:document.documentElement.className,xs:xs&&xs.className,primary:getComputedStyle(document.documentElement).getPropertyValue('--primary'),
          ice:getComputedStyle(document.documentElement).getPropertyValue('--xmas-ice')}}""")
        await pg.screenshot(path="shots/style_none_on.jpg", type="jpeg", quality=80)
        await ctx.close()
        # reduced motion
        ctx=await b.new_context(viewport={"width":1440,"height":900}, reduced_motion="reduce")
        await ctx.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
        pg=await ctx.new_page(); await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(3500)
        out["reduced"]=await pg.evaluate("""()=>{const xs=document.querySelector('.xs');return {html:document.documentElement.className,
          xs:xs&&xs.className,display:xs&&getComputedStyle(xs).display}}""")
        await pg.screenshot(path="shots/reduced_motion.jpg", type="jpeg", quality=80)
        await ctx.close()
        # watch page snow check
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        await ctx.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
        pg=await ctx.new_page(); await pg.goto(BASE+"/watch/miss-kobayashi-s-dragon-maid-e7rrb5", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(5000)
        out["watch"]=await pg.evaluate("""()=>{const xs=document.querySelector('.xs');
          return {html:document.documentElement.className,xs:xs&&xs.className,
            hasXsNode:!!xs, bodyFirst:[...document.body.children].slice(0,4).map(e=>e.className||e.tagName)}}""")
        await ctx.close(); await b.close()
    json.dump(out,open("variants.json","w"),indent=1)
    for k,v in out.items(): print(k, json.dumps(v)[:600])
asyncio.run(main())
