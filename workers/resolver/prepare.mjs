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
`function fetchHtml(url) {
  throw new Error("animedunya shells out to curl, which this runtime does not provide");
}`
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
