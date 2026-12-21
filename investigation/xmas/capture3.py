import asyncio, json, base64
from playwright.async_api import async_playwright
BASE="https://reanime.cz"
async def state(pg):
    return await pg.evaluate("""()=>{const h=document.documentElement,xo=document.querySelector('.xo'),xs=document.querySelector('.xs');
      return {html:h.className,xo:xo?xo.className:null,xs:xs?xs.className:null,
        btn:(()=>{const b=document.querySelector('header button[aria-label*=Christmas]');return b?{aria:b.getAttribute('aria-label'),title:b.getAttribute('title')}:null})()}}""")
async def main():
    out={}
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        await ctx.add_cookies([{"name":"xmasTheme","value":"1","domain":"reanime.cz","path":"/"}])
        pg=await ctx.new_page()
        await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=60000); await pg.wait_for_timeout(3500)
        # options popover
        await pg.locator("header button[aria-label*='Christmas']").first.click()
        await pg.wait_for_timeout(1200)
        out["options"]=await pg.evaluate("""()=>{const ps=[...document.querySelectorAll('[role=menu],[role=dialog],[class*=popover],[class*=sheet],[class*=xt-tip]')].filter(e=>e.offsetHeight>0);
          return ps.map(e=>({cls:e.className.slice(0,80),role:e.getAttribute('role'),text:e.innerText.replace(/\\n+/g,' | ').slice(0,400),
            controls:[...e.querySelectorAll('button,[role=switch],input')].map(c=>({tag:c.tagName,role:c.getAttribute('role'),aria:c.getAttribute('aria-label'),text:(c.innerText||'').trim().slice(0,30)}))}))}""")
        await pg.screenshot(path="shots/options_popover.jpg", type="jpeg", quality=85)
        # extract blob textures
        urls=await pg.evaluate("""()=>{const xo=document.querySelector('.xo');if(!xo)return {};const s=getComputedStyle(xo);
          const o={};for(const k of ['--xo-ice','--xo-frost'])o[k]=s.getPropertyValue(k).trim();return o}""")
        out["blob_urls"]=urls
        for k,v in urls.items():
            m=v.replace("url(","").replace(")","").replace("'","").replace('"','')
            if m.startswith("blob:"):
                data=await pg.evaluate("""async(u)=>{const r=await fetch(u);const b=await r.blob();const ab=await b.arrayBuffer();
                  let bin='';const a=new Uint8Array(ab);for(let i=0;i<a.length;i++)bin+=String.fromCharCode(a[i]);return btoa(bin)}""", m)
                fn=f"assets/{k.strip('-').replace('--','')}.bin"
                open(fn,"wb").write(base64.b64decode(data))
                out[k]={"file":fn,"bytes":len(base64.b64decode(data))}
        # turn off via options switch
        out["options_html"]=await pg.evaluate("""()=>{const ps=[...document.querySelectorAll('[role=menu],[role=dialog],[class*=popover],[class*=xt-tip]')].filter(e=>e.offsetHeight>0);
          return ps.length?ps[0].outerHTML.replace(/\\s+/g,' ').slice(0,2500):null}""")
        clicked=False
        for sel in ["[role=switch]","button[aria-label*='off']","button[aria-label*='Off']"]:
            try:
                await pg.locator(sel).first.click(timeout=2000); clicked=True; break
            except: pass
        if not clicked:
            try:
                await pg.get_by_text("Turn off", exact=False).first.click(timeout=2500); clicked=True
            except: pass
        out["off_clicked"]=clicked
        prev=0
        for t in [0,100,200,300,450,600,800,1000,1300,1700]:
            await pg.wait_for_timeout(0 if t==0 else t-prev); prev=t
            out[f"off_{t}"]=await state(pg)
            await pg.screenshot(path=f"shots/off2_{t:04d}.jpg", type="jpeg", quality=72)
        # long-run snow: re-enable, wait 12s
        await pg.locator("header button[aria-label*='Christmas']").first.click(); await pg.wait_for_timeout(4000)
        out["snow_4s"]=await state(pg)
        await pg.wait_for_timeout(8000)
        out["snow_12s"]=await state(pg)
        await pg.screenshot(path="shots/snow_12s.jpg", type="jpeg", quality=80)
        # caption structure
        await pg.locator("header button[aria-label*='Christmas']").first.click(); await pg.wait_for_timeout(1200)
        out["caption_html"]=await pg.evaluate("""()=>{const c=document.querySelector('.xo-caption');return c?c.outerHTML.replace(/\\s+/g,' ').slice(0,1200):null}""")
        await ctx.close(); await b.close()
    json.dump(out,open("capture3.json","w"),indent=1)
    for k,v in out.items():
        print(k, json.dumps(v)[:420] if not isinstance(v,str) else v[:300])
asyncio.run(main())
