#!/usr/bin/env node
/**
 * Builds the Cloudflare Worker copy of the Anivexa API.
 *
 * The upstream repo (walterwhite-69/Anivexa-API) is cloned rather than vendored
 * so the resolver stays third-party code, then patched for the Workers runtime:
 * `node:child_process` and `node:vm` do not exist there, the on-disk cache needs
 * a guard, and AniList has to be reached through our own proxy because it
 * refuses Worker egress.
 */
import { execFileSync } from 'node:child_process';
import { cpSync, mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const target = resolve(process.argv[2] ?? join(here, '.build'));
const upstream = process.env.ANIVEXA_REPO ?? 'https://github.com/walterwhite-69/Anivexa-API';

const replace = (file, from, to) => {
const path = join(target, file);
const source = readFileSync(path, 'utf8');
if (!source.includes(from)) throw new Error(`${file}: pattern not found\n${from.slice(0, 80)}`);
writeFileSync(path, source.replace(from, to));
};

rmSync(target, { recursive: true, force: true });
mkdirSync(target, { recursive: true });
execFileSync('git', ['clone', '--depth', '1', upstream, target], { stdio: 'inherit' });

// child_process is not part of the Workers runtime; animedunya is the only user.
replace('providers/animedunya.js', 'import child_process from "node:child_process";\n', '');
replace(
'providers/animedunya.js',
`function fetchHtml(url) {
  const cmd = \`curl -s -L -A "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36" -H "Accept: text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8" -H "Accept-Language: en-US,en;q=0.9" "\${url}"\`;
  return child_process.execSync(cmd, { encoding: "utf-8", maxBuffer: 10 * 1024 * 1024 });
}`,
`async function fetchHtml(url) {
  const res = await fetch(url, {
    headers: {
      "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36",
      Accept: "text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8",
      "Accept-Language": "en-US,en;q=0.9"
    }
  });
  if (!res.ok) throw new Error(\`animedunya \${res.status}\`);
  return await res.text();
}`
);
// The curl call was synchronous, so its callers have to await the fetch.
replace('providers/animedunya.js', 'const html = fetchHtml(', 'const html = await fetchHtml(');
replace('providers/animedunya.js', 'const html = fetchHtml(', 'const html = await fetchHtml(');

// wreq-js drives a native TLS client that the Workers runtime cannot load, so the
// session wrapper is replaced with plain fetch: the providers keep their own
// headers and warm-up calls, they just lose the browser fingerprint.
writeFileSync(
  join(target, 'core/wreq.js'),
  `const sessions = new Set();

// wreq-js sends a full browser header set; without it several sites answer 403.
const DEFAULT_HEADERS = {
  'user-agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
  'accept-language': 'en-US,en;q=0.9',
  'sec-ch-ua': '"Chromium";v="131", "Not_A Brand";v="24"',
  'sec-ch-ua-mobile': '?0',
  'sec-ch-ua-platform': '"Windows"'
};

export async function wreqFetch(url, options = {}) {
  const { session, browser, os, warm, ...request } = options;
  sessions.add(session ?? 'default');
  for (const item of warm ?? []) {
    await fetch(item.url, {
      method: item.method ?? 'GET',
      headers: item.headers,
      body: item.body,
      redirect: item.redirect ?? 'follow'
    }).catch(() => null);
  }
  const headers = new Headers(request.headers ?? {});
  for (const [name, value] of Object.entries(DEFAULT_HEADERS)) {
    if (!headers.has(name)) headers.set(name, value);
  }
  return fetch(url, { ...request, headers });
}

export async function closeWreqSessions() {
  sessions.clear();
}
`
);

// node:vm is missing too; the megaplay key extractor only needs a scoped script run.
replace('extractors/megaplay.js', 'import vm from "node:vm";\n', '');
replace(
'extractors/megaplay.js',
'function signMegaPlayUrl(',
`const vm = {
  runInNewContext(code, context) {
    const names = Object.keys(context);
    const run = new Function(...names, "globalThis", code);
    run(...names.map((name) => context[name]), context.globalThis);
  }
};

function signMegaPlayUrl(`
);

// The disk cache resolves import.meta.url, which Workers leave undefined.
replace('core/smartcache.js', 'if (IS_LOCAL_NODE) {', 'if (IS_LOCAL_NODE && typeof import.meta.url === "string") {');

// AniList blocks Worker egress, so every GraphQL call goes through the app.
for (const file of ['core/mapper.js', 'core/anilist.js', 'core/new-provider-utils.js', 'providers/animesalt.js']) {
replace(file, '"https://graphql.anilist.co"', '(process.env.ANILIST_API_URL || "https://graphql.anilist.co")');
}
replace('core/anilist.js', 'var ANILIST_WEB = "https://anilist.co";', 'var ANILIST_WEB = process.env.ANILIST_WEB_URL || "https://anilist.co";');

cpSync(join(here, 'wrangler.toml'), join(target, 'wrangler.toml'));
cpSync(join(here, 'stubs'), join(target, 'stubs'), { recursive: true });
console.log(`resolver prepared at ${target}`);
