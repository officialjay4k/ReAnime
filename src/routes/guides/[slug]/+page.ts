import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

const pages = import.meta.glob('$lib/data/guides/*.html', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;

export const load: PageLoad = ({ params }) => {
const key = Object.keys(pages).find((path) => path.endsWith(`/${params.slug}.html`));
if (!key) error(404, 'Guide not found');
return { slug: params.slug, html: pages[key] };
};
