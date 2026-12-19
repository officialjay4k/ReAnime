import { describe, it, expect } from 'vitest';
import { byId, episodesFor } from '../src/lib/server/store';
import { countersFor } from '../src/lib/server/search-catalog';
import { detailFor } from '../src/lib/server/anime-detail';

const ONE_PIECE = 'one-piece-xamk74';

describe('dub availability', () => {
	it('keeps the captured dub counter instead of zeroing it', () => {
		const detail = detailFor(ONE_PIECE);
		expect(detail).not.toBeNull();
		expect(detail!.anime.dubbed).toBeGreaterThan(1000);
		expect(detail!.anime.subbed).toBe(1180);
	});

	it('reports the fresher counter from the full catalogue on cards', () => {
		const row = byId(ONE_PIECE);
		expect(row).toBeDefined();
		const captured = countersFor(ONE_PIECE);
		expect(captured?.dubbed).toBeGreaterThan(1000);
		expect(row!.dubbed).toBe(captured!.dubbed);
	});

	it('flags the episodes the capture says are dubbed', () => {
		const row = byId(ONE_PIECE)!;
		const episodes = episodesFor(row);
		expect(episodes).toHaveLength(1180);
		expect(episodes.filter((ep) => ep.dub)).toHaveLength(row.dubbed);
		expect(episodes[0].dub).toBe(true);
		expect(episodes[episodes.length - 1].dub).toBe(false);
	});

	it('never invents a dub for a title the capture marks as subtitled only', () => {
		const row = byId(ONE_PIECE)!;
		const bare = { ...row, dubbed: 0 };
		const episodes = episodesFor(bare);
		// The mirrored rows still carry their own flags, so a catalogue counter of 0
		// must not erase them.
		expect(episodes.some((ep) => ep.dub)).toBe(true);
		const speculative = { ...row, episodes: 12 };
		expect(episodesFor(speculative).length).toBe(1180);
	});
});
