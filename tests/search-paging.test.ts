import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import { call } from './helpers/api';

/**
 * The search grid asks for 36 rows and moves the offset by 36. When the API
 * capped a page at 20, each page rendered 20 titles and the next request started
 * 36 rows in, so 16 titles per boundary were never shown.
 */

const page = async (offset: number) => {
	const res = await call(null, `/search?q=&limit=36&offset=${offset}`);
	expect(res.status).toBe(200);
	return res.body as {
		results: { anime_id: number | string }[];
		limit: number;
		offset: number;
		total: number;
	};
};

describe('search paging', () => {
	it('returns the number of rows the grid asked for', async () => {
		const first = await page(0);
		expect(first.limit).toBe(36);
		expect(first.results.length).toBe(36);
	});

	it('does not skip titles between pages', async () => {
		const first = await page(0);
		const second = await page(36);
		expect(second.results.length).toBe(36);
		const seen = new Set(first.results.map((r) => r.anime_id));
		expect(second.results.filter((r) => seen.has(r.anime_id))).toHaveLength(0);
	});

	it('reports the offset it was asked for', async () => {
		const second = await page(36);
		expect(second.offset).toBe(36);
	});
});
