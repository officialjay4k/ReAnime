import asyncio, json
from playwright.async_api import async_playwright
async def main():
    out=[]
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        await ctx.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
        pg=await ctx.new_page(); await pg.goto("https://reanime.cz/home", wait_until="domcontentloaded", timeout=45000)
        for i in range(45):
            await pg.wait_for_timeout(2000)
            out.append(await pg.evaluate("""()=>{const xs=document.querySelector('.xs');if(!xs)return {t:0,cls:null,display:null};
              const s=getComputedStyle(xs);return {cls:xs.className,display:s.display,opacity:s.opacity}}"""))
        await b.close()
    json.dump(out,open("snowlong.json","w"),indent=1)
    on=[i*2 for i,x in enumerate(out) if x.get('display')=='block']
    print("display:block at seconds:",on)
asyncio.run(main())
