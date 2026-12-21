import { describe, expect, it } from 'vitest';
import { attributedOnly, isAttributed } from '../src/lib/server/comment-visibility';

describe('comment authorship', () => {
	it('keeps a row written by a local account', () => {
		expect(isAttributed({ user_id: 'u_1' })).toBe(true);
	});

	it('drops a row that only carries an author snapshot', () => {
		expect(isAttributed({ user_id: null, author_snapshot: { username: 'rock098' } })).toBe(false);
	});

	it('drops a row with no author at all', () => {
		expect(isAttributed({})).toBe(false);
	});

	it('filters a mixed thread down to its own members', () => {
		const rows = [
			{ id: 'a', user_id: 'u_1' },
			{ id: 'b', user_id: null, author_snapshot: { username: 'someone' } },
			{ id: 'c', user_id: '' },
			{ id: 'd', user_id: 'u_2' }
		];
		expect(attributedOnly(rows).map((r) => r.id)).toEqual(['a', 'd']);
	});

	it('leaves an already clean thread untouched', () => {
		const rows = [{ id: 'a', user_id: 'u_1' }];
		expect(attributedOnly(rows)).toHaveLength(1);
	});
});
