// Extracts real pages from reanime.cz: the hydrated DOM, every stylesheet,
// script chunk, font and image the browser actually received. Nothing here is
// re-authored — the captured markup is what upstream served, and the assets are
// byte-for-byte copies. Output lands in static/mirror/ so SvelteKit serves it.
//
//   node scripts/mirror.mjs /watch/iris-out-3q6ex4 /home /anime/iris-out-3q6ex4
//
// Credentials come from REANIME_EMAIL / REANIME_PASSWORD and are never written.
import { chromium } from 'playwright';
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';

const BASE = 'https://reanime.cz';
const OUT = 'static/mirror';
const routes = process.argv.slice(2);
if (!routes.length) {
  console.error('usage: node scripts/mirror.mjs <route> [route...]');
  process.exit(1);
}

const safeName = (route) =>
  (route.replace(/^\//, '').replace(/[/?=&]/g, '_') || 'index') + '.html';

async function login(page) {
  const email = process.env.REANIME_EMAIL;
  const password = process.env.REANIME_PASSWORD;
  if (!email || !password) return 'skipped (no credentials in env)';
  await page.goto(BASE, { waitUntil: 'domcontentloaded' });
  const trigger = await page
    .locator(
      'button:has-text("SIGN IN"), a:has-text("SIGN IN"), button:has-text("Sign in"), a:has-text("Sign in")'
    )
    .first();
  if (!(await trigger.count())) return 'no sign-in control found';
  await trigger.click();
  const emailInput = page
    .locator('input[type="email"], input[name="email"], input[autocomplete="email"]')
    .first();
  await emailInput.waitFor({ timeout: 15000 });
  await emailInput.fill(email);
  const pwInput = page.locator('input[type="password"]').first();
  await pwInput.fill(password);
  const submit = page
    .locator('button[type="submit"], form button:has-text("Sign in"), form button:has-text("SIGN IN"), button:has-text("Log in"), button:has-text("Login")')
    .first();
  await submit.click();
  await page.waitForTimeout(3500);
  const signedIn = await page.evaluate(
    () => !/SIGN IN/i.test(document.body.innerText.slice(0, 4000))
  );
  return signedIn ? 'signed in' : 'submit attempted, banner still shows SIGN IN';
}

const browser = await chromium.launch();
const context = await browser.newContext({
  viewport: { width: 1920, height: 1080 },
  deviceScaleFactor: 1
});
const page = await context.newPage();

const status = await login(page);
console.log('login:', status);

const manifest = { capturedAt: new Date().toISOString(), login: status, routes: {}, assets: [] };
const seen = new Set();

for (const route of routes) {
  await page.goto(BASE + route, { waitUntil: 'networkidle', timeout: 60000 }).catch(() => {});
  await page.waitForTimeout(2500);

  const html = await page.content();
  const resources = await page.evaluate(() =>
    performance
      .getEntriesByType('resource')
      .map((e) => e.name)
      .filter((n) => n.startsWith(location.origin))
  );
  const urls = [...new Set(resources)]
    .filter((u) => /\.(css|js|woff2?|ttf|otf|png|jpe?g|webp|avif|svg|json)(\?|$)/.test(u))
    .filter((u) => !u.includes('/api/'));

  for (const url of urls) {
    const path = new URL(url).pathname;
    if (seen.has(path)) continue;
    seen.add(path);
    const target = join(OUT, path);
    if (!existsSync(target)) {
      const res = await context.request.get(url).catch(() => null);
      if (!res || !res.ok()) continue;
      const body = await res.body();
      mkdirSync(dirname(target), { recursive: true });
      writeFileSync(target, body);
      manifest.assets.push({ path, bytes: body.length, type: res.headers()['content-type'] });
    }
  }

  const rewritten = html
    .replaceAll('"./assets/', '"/mirror/assets/')
    .replaceAll('"../assets/', '"/mirror/assets/')
    .replaceAll('"/assets/', '"/mirror/assets/')
    .replaceAll("'./assets/", "'/mirror/assets/")
    .replaceAll('url(./assets/', 'url(/mirror/assets/')
    .replaceAll('url(../assets/', 'url(/mirror/assets/')
    .replaceAll('url(/assets/', 'url(/mirror/assets/');

  mkdirSync(join(OUT, 'pages'), { recursive: true });
  writeFileSync(join(OUT, 'pages', safeName(route)), rewritten);
  manifest.routes[route] = {
    file: `pages/${safeName(route)}`,
    bytes: rewritten.length,
    title: await page.title()
  };
  console.log(`captured ${route} -> ${safeName(route)} (${(rewritten.length / 1024) | 0} KB)`);
}

writeFileSync(join(OUT, 'manifest.json'), JSON.stringify(manifest, null, 2));
console.log(`assets: ${manifest.assets.length}`);
await browser.close();
