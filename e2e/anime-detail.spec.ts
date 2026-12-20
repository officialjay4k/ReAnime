/**
 * The anime detail page and the leaderboard, read-only.
 *
 * Both pages once shipped a crash that the API suite cannot see: the detail page
 * keyed its studios by id, upstream lists one studio twice (it is both the
 * animation studio and a producer), and Svelte 5 answers `each_key_duplicate` by
 * aborting the render — the page kept its header and nothing else. The cast tab
 * had the same shape of bug and the leaderboard printed `DELETED` for every
 * imported comment because it looked the author up in the local user table only.
 * These assertions are the ones that would have caught all three.
 */
import { expect, test } from '@playwright/test';

const BASE = process.env.BASE_URL ?? 'http://127.0.0.1:12003';

// `studios` here holds id 28 twice, which is what broke the keyed block.
const DUPLICATE_STUDIO_TITLE = '/anime/the-apothecary-diaries-season-3-nkpfux';

test.describe('@detail anime page', () => {
	test('renders the whole page when upstream lists a studio twice', async ({ page }) => {
		const errors: string[] = [];
		page.on('pageerror', (error) => errors.push(String(error)));
		page.on('console', (message) => {
			if (message.type() === 'error') errors.push(message.text());
		});

		await page.goto(`${BASE}${DUPLICATE_STUDIO_TITLE}`, { waitUntil: 'load' });

		await expect(page.getByRole('tab', { name: 'Overview' })).toBeVisible();
		await expect(page.getByRole('tab', { name: 'Cast' })).toBeVisible();
		await expect(page.getByRole('heading', { level: 1 })).toBeVisible();
		expect(errors, errors.join('\n')).toEqual([]);
	});

	test('cast tab lists characters with a portrait and a voice actor', async ({ page }) => {
		await page.goto(`${BASE}${DUPLICATE_STUDIO_TITLE}`, { waitUntil: 'load' });
		await page.getByRole('tab', { name: 'Cast' }).click();

		const row = page.locator('.cast-row').first();
		await expect(row).toBeVisible();
		await expect(row.locator('img').first()).toHaveAttribute('src', /^https?:\/\//);
		await expect(row).toContainText(/Japanese|English/);
	});
});

test.describe('@detail leaderboard', () => {
test('renders the board and never labels a member deleted', async ({ page }) => {
await page.goto(`${BASE}/leaderboard`, { waitUntil: 'load' });

await expect(page.getByRole('heading', { name: /global ranking/i })).toBeVisible();
// The throwaway store starts empty, so the cards may be absent; when they
// exist they must carry a name. The snapshot-author path itself is covered
// by tests/leaderboard-authors.test.ts, which can seed an imported row.
const cards = page.locator('.lb-list article');
for (const card of await cards.all()) expect(await card.innerText()).not.toMatch(/deleted/i);
});
});
