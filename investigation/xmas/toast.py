import asyncio, json
from playwright.async_api import async_playwright
async def main():
    async with async_playwright() as p:
        b=await p.chromium.launch(); ctx=await b.new_context(viewport={"width":1440,"height":900}); pg=await ctx.new_page()
        await pg.goto("https://reanime.cz/home", wait_until="domcontentloaded", timeout=45000); await pg.wait_for_timeout(3000)
        out=await pg.evaluate("""()=>{const t=document.querySelector('.xt-tip');return t?{html:t.outerHTML.replace(/\\s+/g,' ').slice(0,1800),
          rect:t.getBoundingClientRect().toJSON(),text:t.innerText.replace(/\\n+/g,' | ')}:null}""")
        print(json.dumps(out)[:2200])
        try:
            el=pg.locator(".xt-tip").first
            await el.screenshot(path="shots/try_it_toast.png")
        except Exception as e: print("shot err",str(e)[:80])
        await pg.screenshot(path="shots/try_it_page.jpg", type="jpeg", quality=80)
        await b.close()
asyncio.run(main())
