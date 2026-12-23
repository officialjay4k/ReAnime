import { describe, expect, it } from 'vitest';
import { arrivedIds } from '../src/lib/chat-flash';

describe('arrivedIds', () => {
	it('ignores the first batch', () => {
		expect(arrivedIds([], [{ id: 1 }, { id: 2 }])).toEqual([]);
	});

	it('returns only the ids that were not there before', () => {
		expect(arrivedIds([1, 2], [{ id: 1 }, { id: 2 }, { id: 3 }])).toEqual(['3']);
	});

	it('returns nothing when a poll brings the same list', () => {
		expect(arrivedIds(['a'], [{ id: 'a' }])).toEqual([]);
	});
});
