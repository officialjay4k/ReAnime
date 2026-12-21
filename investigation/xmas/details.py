import asyncio, json
from playwright.async_api import async_playwright
BASE="https://reanime.cz"
async def shots(pg, tag):
    got={}
    targets={"header":"header","hero_buttons":"main a[href*='watch'], main a[href*='details']",
             "card":"a[href^='/anime/']","section_h":"h2","sidebar":"nav, aside",
             "trending":"[class*=trend], h2"}
    for name,sel in targets.items():
        try:
            el=pg.locator(sel).first
            if await el.count():
                await el.screenshot(path=f"shots/detail_{tag}_{name}.png")
                got[name]=True
        except Exception as e: got[name]=str(e)[:40]
    return got
async def main():
    out={}
    async with async_playwright() as p:
        b=await p.chromium.launch()
        # OFF
        ctx=await b.new_context(viewport={"width":1440,"height":900}); pg=await ctx.new_page()
        await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(3500)
        out["off"]=await shots(pg,"off")
        # hover a card off
        try:
            await pg.locator("a[href^='/anime/']").first.hover(); await pg.wait_for_timeout(900)
            await pg.locator("a[href^='/anime/']").first.screenshot(path="shots/detail_off_card_hover.png")
        except: pass
        await ctx.close()
        # ON
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        await ctx.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
        pg=await ctx.new_page(); await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(3500)
        out["on"]=await shots(pg,"on")
        try:
            await pg.locator("a[href^='/anime/']").first.hover(); await pg.wait_for_timeout(1200)
            await pg.locator("a[href^='/anime/']").first.screenshot(path="shots/detail_on_card_hover.png")
        except: pass
        # xf-caps off
        await pg.evaluate("document.documentElement.classList.remove('xf-caps')"); await pg.wait_for_timeout(600)
        await pg.screenshot(path="shots/xf_caps_off_home.jpg", type="jpeg", quality=80)
        await pg.evaluate("document.documentElement.classList.add('xf-caps')"); await pg.wait_for_timeout(600)
        await pg.screenshot(path="shots/xf_caps_on_home.jpg", type="jpeg", quality=80)
        # anime page details
        await pg.goto(BASE+"/anime/miss-kobayashi-s-dragon-maid-e7rrb5", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(3000)
        await pg.screenshot(path="shots/anime_xmas_1440.jpg", type="jpeg", quality=80)
        # leaderboard + shop + community
        for n,path in {"leaderboard":"/leaderboard","shop":"/shop","community":"/community","search":"/search"}.items():
            await pg.goto(BASE+path, wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(2500)
            await pg.screenshot(path=f"shots/{n}_xmas_1440.jpg", type="jpeg", quality=80)
        # FPS with snow on
        await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(2500)
        out["fps_on"]=await pg.evaluate("""()=>new Promise(r=>{let n=0;const t0=performance.now();
          function f(){n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r(Math.round(n/((performance.now()-t0)/1000)))}requestAnimationFrame(f)})""")
        await ctx.close()
        # FPS off
        ctx=await b.new_context(viewport={"width":1440,"height":900}); pg=await ctx.new_page()
        await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(2500)
        out["fps_off"]=await pg.evaluate("""()=>new Promise(r=>{let n=0;const t0=performance.now();
          function f(){n++;if(performance.now()-t0<2000)requestAnimationFrame(f);else r(Math.round(n/((performance.now()-t0)/1000)))}requestAnimationFrame(f)})""")
        await ctx.close(); await b.close()
    json.dump(out,open("details.json","w"),indent=1)
    print(json.dumps(out)[:600])
asyncio.run(main())
