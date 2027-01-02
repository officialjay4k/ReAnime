import type { PageLoad } from './$types';

const label = (id: string) =>
id
.replace(/^(plate|fx|title|frame|badge|banner)_/, '')
.replace(/[_-]+/g, ' ')
.replace(/\b\w/g, (m) => m.toUpperCase());

export const load: PageLoad = async ({ fetch }) => {
const res = await fetch('/api/v1/shop').catch(() => null);
const shop = res && res.ok ? await res.json() : { categories: [], owned: [] };
const all = shop.items ?? (shop.categories ?? []).flatMap((c: any) => c.items ?? []);
const byId = new Map<string, any>(all.map((i: any) => [String(i.id), i]));

// A claim can outlive the catalogue entry it points at, so the API resolves each
// purchase against every catalogue the build has shipped. Trust that answer first;
// fall back to the shelf, then to a label made from the id.
const seen = new Set<string>();
const items: any[] = [];
for (const o of shop.owned ?? []) {
const id = String(typeof o === 'string' ? o : o.id);
if (seen.has(id)) continue;
seen.add(id);
const owned = typeof o === 'object' ? o : { id };
const known = byId.get(id);
if (owned.name) items.push({ ...(known ?? {}), ...owned, id });
else if (known) items.push(known);
else
items.push({
id,
type: owned.type || 'legacy',
name: label(id),
description: 'Owned before this shop opened.',
price: 0,
rarity: 'legacy',
image: ''
});
}

return { items };
};
