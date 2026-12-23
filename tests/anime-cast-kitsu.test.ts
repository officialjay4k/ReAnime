import { afterEach, describe, expect, it, vi } from 'vitest';

/**
 * The Kitsu fallback only exists because AniList refuses this deployment. What it
 * must not do is attach some other show's cast: the slug names a title, and only an
 * exact title match may answer.
 */
const search = (titles: string[], id = '8736') => ({
	ok: true,
	json: async () => ({ data: [{ id, attributes: { canonicalTitle: titles[0], titles } }] })
});

const characters = (
	rows: Array<{ role: string; name: string; native?: string; image?: string }>
) => ({
	ok: true,
	json: async () => ({
		data: rows.map((row, index) => ({
			id: String(index),
			attributes: { role: row.role },
			relationships: { character: { data: { id: String(1000 + index) } } }
		})),
		included: rows.map((row, index) => ({
			id: String(1000 + index),
			attributes: {
				canonicalName: row.name,
				names: { en: row.name, ja_jp: row.native ?? '' },
				image: { original: row.image ?? `https://example.test/${index}.jpg` }
			}
		}))
	})
});

afterEach(() => vi.unstubAllGlobals());

describe('remoteCast', () => {
	it('maps Kitsu characters and their roles onto the cast rows', async () => {
		const calls: string[] = [];
		vi.stubGlobal('fetch', async (url: string) => {
			calls.push(url);
			return url.includes('/characters')
				? characters([
						{ role: 'main', name: 'Yuuichirou Hyakuya', native: '百夜優一郎' },
						{ role: 'supporting', name: 'Shinoa Hiiragi' }
					])
				: search(['Seraph of the End: Vampire Reign', 'Owari no Seraph']);
		});
		const { remoteCast } = await import('../src/lib/server/anime-resolve');
		const cast = await remoteCast('seraph-of-the-end-vampire-reign-sabc12');
		expect(calls[0]).toContain('filter[text]=seraph%20of%20the%20end%20vampire%20reign');
		expect(calls[1]).toContain('/anime/8736/characters');
		expect(cast?.characters.map((row: any) => [row.name, row.role])).toEqual([
			['Yuuichirou Hyakuya', 'MAIN'],
			['Shinoa Hiiragi', 'SUPPORTING']
		]);
		expect(cast?.characters[0].native_name).toBe('百夜優一郎');
		// Kitsu's resource id keeps rows keyed the way the reference keys them.
		expect(cast?.characters[0].id).toBe(1000);
		// Kitsu's castings endpoint is broken, so a row must not claim an actor.
		expect(cast?.characters[0].voice_actors).toEqual([]);
	});

	it('refuses a search hit whose titles do not name the slug', async () => {
		vi.stubGlobal('fetch', async (url: string) =>
			url.includes('/characters')
				? characters([{ role: 'main', name: 'Someone Else' }])
				: search(['Seraph of the End: Battle in Nagoya'])
		);
		const { remoteCast } = await import('../src/lib/server/anime-resolve');
		expect(await remoteCast('seraph-of-the-end-vampire-reign-zzz999')).toBeNull();
	});

	it('survives Kitsu being unreachable', async () => {
		vi.stubGlobal('fetch', async () => {
			throw new TypeError('fetch failed');
		});
		const { remoteCast } = await import('../src/lib/server/anime-resolve');
		expect(await remoteCast('nonexistent-title-abc123')).toBeNull();
	});
});
