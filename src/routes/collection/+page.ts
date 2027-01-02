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

// A claim can outlive the catalogue entry it points at: the account owned it
// before this build's shop existed. Render what was bought rather than
// dropping it for want of a price tag.
const items = (shop.owned ?? []).map((o: any) => {
const id = String(typeof o === 'string' ? o : o.id);
const known = byId.get(id);
if (known) return known;
return {
id,
type: (typeof o === 'object' && o.type) || 'legacy',
name: label(id),
description: 'Owned before this shop opened.',
price: 0,
rarity: 'legacy',
image: ''
};
});

return { items };
};
