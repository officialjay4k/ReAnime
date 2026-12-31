import { error } from '@sveltejs/kit';
import type { PageLoad } from './$types';

type Wire = Record<string, any>;

const dateLabel = (iso?: string) => {
	if (!iso) return '';
	const at = new Date(iso);
	if (Number.isNaN(at.getTime())) return '';
	return at.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
};

/**
 * The article page was written against mirrored posts (`cover`, `date`, `read`)
 * while the news API speaks `image`/`published_at`/`read_minutes`. Mapping here
 * keeps the markup single-shape instead of teaching every field two names.
 */
const normalise = (raw: Wire) => ({
	...raw,
	author: raw.author ?? raw.byline ?? raw.source ?? '',
	cover: raw.cover ?? raw.hero ?? raw.image ?? '',
	datetime: raw.datetime ?? raw.published_at ?? '',
	date: raw.date ?? dateLabel(raw.published_at),
	read: raw.read ?? (raw.read_minutes ? `${raw.read_minutes} min read` : '')
});

export const load: PageLoad = async ({ params, fetch }) => {
	const res = await fetch(`/api/v1/news/${params.slug}`).catch(() => null);
	if (!res) throw error(503, 'News is unavailable right now');
	if (res.status === 404) throw error(404, 'Article not found');
	const data = await res.json().catch(() => null);
	if (!data) throw error(503, 'News is unavailable right now');
	const list = await fetch('/api/v1/news')
		.then((r) => (r.ok ? r.json() : null))
		.catch(() => null);
	return {
		...data,
		article: data.article ? normalise(data.article) : data.article,
		more: (list?.data ?? []).filter((a: any) => a.slug !== params.slug).slice(0, 3)
	};
};
