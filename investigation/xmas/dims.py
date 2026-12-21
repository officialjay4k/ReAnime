import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":1440,"height":900})
        pg=await ctx.new_page(); await pg.goto("https://reanime.cz/home", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(2500)
        await pg.locator("header button[aria-label*='Christmas']").first.click(); await pg.wait_for_timeout(1400)
        out=await pg.evaluate("""async()=>{
          const xo=document.querySelector('.xo'); const s=getComputedStyle(xo);
          const res={};
          for(const k of ['--xo-ice','--xo-frost']){
            const v=s.getPropertyValue(k).trim(); const m=v.slice(v.indexOf('blob:'), v.length-1).replace(/['")]/g,'');
            res[k]=await new Promise(r=>{const i=new Image();i.onload=()=>r({w:i.naturalWidth,h:i.naturalHeight});i.onerror=()=>r({err:1});i.src=m});
          }
          res.bgIce=s.getPropertyValue('background-size');
          const xs=document.querySelector('.xs'); if(xs){const cs=getComputedStyle(xs);
            res.xsMask=cs.maskImage||cs.webkitMaskImage; res.xsZ=cs.zIndex; res.xsInset=cs.inset;}
          return res}""")
        print(json.dumps(out,indent=1))
        # snow texture natural sizes
        await pg.wait_for_timeout(1500)
        sizes=await pg.evaluate("""async()=>{const urls=['/xmas/snow-far.webp','/xmas/snow-mid.webp','/xmas/snow-near.webp','/xmas/frost-card.webp','/xmas/frost-card-br.webp'];const o={};
          for(const u of urls){o[u]=await new Promise(r=>{const i=new Image();i.onload=()=>r([i.naturalWidth,i.naturalHeight]);i.onerror=()=>r('err');i.src=u})}return o}""")
        print(json.dumps(sizes))
        await b.close()
asyncio.run(main())
