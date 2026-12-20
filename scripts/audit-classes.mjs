import fs from 'node:fs';
import path from 'node:path';

const vendorDir = 'src/lib/vendor';
let css = '';
for (const f of fs.readdirSync(vendorDir)) {
  if (f.endsWith('.css')) css += fs.readFileSync(path.join(vendorDir, f), 'utf8') + '\n';
}
css += fs.readFileSync('src/app.css', 'utf8');

const escapeClass = (c) => '.' + c.replace(/[^a-zA-Z0-9_-]/g, (m) => '\\' + m);
const escapeRe = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function walk(dir, out = []) {
  for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
    const p = path.join(dir, e.name);
    if (e.isDirectory()) walk(p, out);
    else if (p.endsWith('.svelte')) out.push(p);
  }
  return out;
}

const files = walk('src');

// A component's own <style> block defines its classes just as the global sheet
// does, and Svelte only hashes the selector, not the name. Without this the
// audit reports every scoped class (`ar-zone`, `auth-panel`) as undefined.
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  for (const m of src.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)) css += m[1] + '\n';
}

// Tokens that came out of a template expression rather than a class list, and
// Svelte's generated scope hashes, are not classes anyone can define.
const isClass = (tok) =>
  /^-?[a-zA-Z][a-zA-Z0-9_:/-]*(\[[^\]\s]*\])?$/.test(tok) &&
  !/^c-[a-z0-9]{6,8}$/.test(tok) &&
  !tok.includes('$');

const used = new Map();
for (const file of files) {
  const src = fs.readFileSync(file, 'utf8');
  const re = /class=(?:"([^"]*)"|\{`([^`]*)`\})/g;
  let m;
  while ((m = re.exec(src))) {
    const text = m[1] ?? m[2] ?? '';
    if (text.includes('{')) continue;
    for (const tok of text.split(/\s+/)) {
      if (!tok || !isClass(tok)) continue;
      used.set(tok, (used.get(tok) ?? new Set()).add(file));
    }
  }
}

const missing = [];
for (const tok of used.keys()) {
  const sel = escapeClass(tok);
  const re = new RegExp(escapeRe(sel) + '(?![a-zA-Z0-9_-])');
  if (!re.test(css)) missing.push(tok);
}

fs.writeFileSync('docs/parity/missing-classes.txt', missing.sort().join('\n') + '\n');
console.log('used', used.size, 'missing', missing.length);
