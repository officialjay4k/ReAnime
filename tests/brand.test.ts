import { readFileSync, readdirSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

const walk = (dir: string, out: string[] = []): string[] => {
for (const entry of readdirSync(dir)) {
const full = join(dir, entry);
if (statSync(full).isDirectory()) walk(full, out);
else if (/\.(svelte|ts|html)$/.test(entry)) out.push(full);
}
return out;
};

describe('the wordmark the site ships under', () => {
const files = [...walk('src/routes'), ...walk('src/lib/components')];

it('carries no leftover of the name it replaced', () => {
const stale = files.filter((file) => /Re:ANIME|RE:ANIME/.test(readFileSync(file, 'utf8')));
expect(stale).toEqual([]);
});

it('names CloudHub in the document title and the manifest', () => {
expect(readFileSync('src/routes/+page.svelte', 'utf8')).toContain('<title>CloudHub');
const manifest = JSON.parse(readFileSync('static/manifest.json', 'utf8'));
expect(manifest.name).toBe('CloudHub');
});
});
