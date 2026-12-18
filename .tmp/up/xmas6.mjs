import { chromium } from 'playwright';
const b = await chromium.launch();
const ctx = await b.newContext({ viewport: { width: 1440, height: 900 } });
await ctx.addCookies([{ name: 'xmasTheme', value: '1', domain: '.reanime.cz', path: '/' }]);
const p = await ctx.newPage();
await p.goto('https://reanime.cz/home', { waitUntil: 'networkidle' });
await p.waitForTimeout(2500);
const info = await p.evaluate(() => {
  const caps = [...document.querySelectorAll('.xf-cap')].map((el) => ({ cls: el.className, style: el.getAttribute('style')?.slice(0, 160) }));
  const cta = document.querySelector('.header-cta');
  const ctaBefore = cta ? getComputedStyle(cta, '::before').backgroundImage.slice(0, 120) : null;
  const ctaBeforeH = cta ? getComputedStyle(cta, '::before').height : null;
  const watch = document.querySelector('a[href*="/watch"], button');
  const btnClasses = [...document.querySelectorAll('button, a')].filter((el) => el.className?.toString().includes('-skew-x-12')).slice(0, 3).map((el) => el.className.toString());
  return { capsCount: caps.length, caps: caps.slice(0, 6), ctaBefore, ctaBeforeH, btnClasses };
});
console.log(JSON.stringify(info, null, 1));
await b.close();
