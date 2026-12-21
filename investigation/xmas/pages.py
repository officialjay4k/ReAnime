import asyncio, json
from playwright.async_api import async_playwright
BASE="https://reanime.cz"
ROUTES={"landing":"/","home":"/home","search":"/search","schedule":"/schedule","community":"/community",
"anime":"/anime/miss-kobayashi-s-dragon-maid-e7rrb5","watch":"/watch/miss-kobayashi-s-dragon-maid-e7rrb5",
"leaderboard":"/leaderboard","settings":"/settings","profile":"/profile","notifications":"/notifications",
"news":"/news","guides":"/guides","support":"/support","watch2gether":"/watch2gether","shop":"/shop",
"requests":"/requests","random":"/random","notfound":"/this-page-does-not-exist-xyz"}
async def main():
    out={}
    async with async_playwright() as p:
        b=await p.chromium.launch()
        for name,path in ROUTES.items():
            out[name]={}
            for vp,(w,h) in {"1440":(1440,900),"390":(390,844)}.items():
                ctx=await b.new_context(viewport={"width":w,"height":h})
                await ctx.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
                pg=await ctx.new_page()
                try:
                    r=await pg.goto(BASE+path, wait_until="domcontentloaded", timeout=45000)
                    await pg.wait_for_timeout(4000)
                    d=await pg.evaluate("""()=>{const h=document.documentElement,xs=document.querySelector('.xs');
                      return {status:0,url:location.pathname,title:document.title,html:h.className,style:h.getAttribute('data-xmas-style'),
                        xs:xs?xs.className:null, xsStyle:xs?{len:getComputedStyle(xs).getPropertyValue('--xs-len'),peak:getComputedStyle(xs).getPropertyValue('--xs-peak')}:null,
                        snowImgs:[...document.querySelectorAll('.xs-fall')].length,
                        xmasEls:document.querySelectorAll('[class*=xs-],[class*=xf-]').length}}""")
                    d["status"]=r.status if r else None
                    out[name][vp]=d
                    await pg.screenshot(path=f"shots/page_{name}_{vp}.jpg", type="jpeg", quality=78)
                except Exception as e:
                    out[name][vp]={"err":str(e)[:100]}
                await ctx.close()
        # a couple of full-page references
        for name,path in {"home":"/home","anime":"/anime/miss-kobayashi-s-dragon-maid-e7rrb5"}.items():
            ctx=await b.new_context(viewport={"width":1440,"height":900})
            await ctx.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
            pg=await ctx.new_page(); await pg.goto(BASE+path, wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(4000)
            await pg.screenshot(path=f"shots/fullpage_{name}_1440.jpg", full_page=True, type="jpeg", quality=70)
            await ctx.close()
        await b.close()
    json.dump(out,open("pages.json","w"),indent=1)
    for n,v in out.items():
        print(n, json.dumps({k:{kk:v[k].get(kk) for kk in ("status","title","html","xs")} for k in v})[:220])
asyncio.run(main())
