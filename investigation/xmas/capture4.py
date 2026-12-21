import asyncio, json, base64
from playwright.async_api import async_playwright
BASE="https://reanime.cz"
async def st(pg):
    return await pg.evaluate("""()=>{const h=document.documentElement,xo=document.querySelector('.xo'),xs=document.querySelector('.xs');
      return {html:h.className,xo:xo?xo.className:null,xs:xs?xs.className:null,
        btn:(()=>{const b=document.querySelector('header button[aria-label*=Christmas]');return b?b.getAttribute('title'):null})()}}""")
async def main():
    out={}
    async with async_playwright() as p:
        b=await p.chromium.launch()
        ctx=await b.new_context(viewport={"width":1440,"height":900})
        pg=await ctx.new_page()
        await pg.goto(BASE+"/home", wait_until="domcontentloaded", timeout=60000); await pg.wait_for_timeout(2500)
        await pg.locator("header button[aria-label*='Christmas']").first.click()
        await pg.wait_for_timeout(1500)
        urls=await pg.evaluate("""()=>{const xo=document.querySelector('.xo');if(!xo)return {};const s=getComputedStyle(xo);const o={};
          for(const k of ['--xo-ice','--xo-frost']){const v=s.getPropertyValue(k).trim();if(v)o[k]=v}return o}""")
        out["blob_urls"]=urls
        for k,v in urls.items():
            m=v[v.find("blob:"):].rstrip(")'\"").strip()
            try:
                data=await pg.evaluate("""async(u)=>{const r=await fetch(u);const b=await r.blob();const ab=await b.arrayBuffer();
                  let bin='';const a=new Uint8Array(ab);for(let i=0;i<a.length;i++)bin+=String.fromCharCode(a[i]);return {b64:btoa(bin),type:b.type,size:b.size}}""", m)
                fn=f"assets/{k.strip('-')}.bin"; open(fn,"wb").write(base64.b64decode(data["b64"]))
                out[k]={"file":fn,"type":data["type"],"bytes":data["size"]}
            except Exception as e: out[k]={"err":str(e)[:80]}
        out["caption_html"]=await pg.evaluate("()=>{const c=document.querySelector('.xo-caption');return c?c.outerHTML.replace(/\\s+/g,' ').slice(0,900):null}")
        out["caption_letters"]=await pg.evaluate("()=>{const c=document.querySelector('.xo-caption');if(!c)return null;return [...c.querySelectorAll('span')].map(s=>({ch:s.textContent,i:s.getAttribute('style')||s.getAttribute('data-i')}))}")
        out["shard_sample"]=await pg.evaluate("""()=>{const s=document.querySelector('.xo-shard');if(!s)return null;const cs=getComputedStyle(s);
          return {style:s.getAttribute('style'),dx:cs.getPropertyValue('--dx'),dy:cs.getPropertyValue('--dy'),dz:cs.getPropertyValue('--dz'),t:cs.getPropertyValue('--t'),d:cs.getPropertyValue('--d')}}""")
        # let it finish
        await pg.wait_for_timeout(3000)
        # snow cycle sampling
        cyc=[]
        for i in range(14):
            cyc.append(await st(pg)); await pg.wait_for_timeout(2500)
        out["snow_cycle"]=cyc
        # open options and switch off
        await pg.locator("header button[aria-label*='Christmas']").first.click(); await pg.wait_for_timeout(900)
        await pg.get_by_text("Switch the look off", exact=False).first.click()
        prev=0
        for t in [0,80,160,240,320,450,600,800,1000,1300,1700,2200]:
            await pg.wait_for_timeout(0 if t==0 else t-prev); prev=t
            out[f"close_{t}"]=await st(pg)
            await pg.screenshot(path=f"shots/close2_{t:04d}.jpg", type="jpeg", quality=72)
        # slider behaviour: turn on, open options, set 20%
        await pg.locator("header button[aria-label*='Christmas']").first.click(); await pg.wait_for_timeout(3500)
        await pg.locator("header button[aria-label*='Christmas']").first.click(); await pg.wait_for_timeout(800)
        try:
            sl=pg.locator("input[type=range]").first
            await sl.fill("20"); await pg.wait_for_timeout(1200)
            out["slider20"]=await pg.evaluate("""()=>{const xs=document.querySelector('.xs');const s=xs?getComputedStyle(xs):null;
              const inp=document.querySelector('input[type=range]');return {val:inp&&inp.value,peak:s&&s.getPropertyValue('--xs-peak'),len:s&&s.getPropertyValue('--xs-len'),cls:xs&&xs.className}}""")
            await pg.screenshot(path="shots/slider_20.jpg", type="jpeg", quality=80)
            await sl.fill("0"); await pg.wait_for_timeout(1200)
            out["slider0"]=await pg.evaluate("""()=>{const xs=document.querySelector('.xs');const s=xs?getComputedStyle(xs):null;
              return {peak:s&&s.getPropertyValue('--xs-peak'),len:s&&s.getPropertyValue('--xs-len'),cls:xs&&xs.className}}""")
            await pg.screenshot(path="shots/slider_0.jpg", type="jpeg", quality=80)
        except Exception as e: out["slider_err"]=str(e)[:120]
        await ctx.close(); await b.close()
    json.dump(out,open("capture4.json","w"),indent=1)
    for k,v in out.items(): print(k, json.dumps(v)[:380])
asyncio.run(main())
