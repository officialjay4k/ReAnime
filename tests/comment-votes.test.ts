import { describe, expect, it } from 'vitest';

import { nextLikeCount, resolveVote, type Vote } from '../src/lib/server/comment-votes';

const VOTES: Vote[] = [1, -1, 0];

describe('resolveVote', () => {
	it('casts a fresh vote', () => {
		expect(resolveVote(0, 1)).toBe(1);
		expect(resolveVote(0, -1)).toBe(-1);
	});

	it('clears a repeated vote', () => {
		expect(resolveVote(1, 1)).toBe(0);
		expect(resolveVote(-1, -1)).toBe(0);
	});

	it('flips between like and dislike', () => {
		expect(resolveVote(1, -1)).toBe(-1);
		expect(resolveVote(-1, 1)).toBe(1);
	});

	it('always clears on an explicit zero', () => {
		for (const prev of VOTES) expect(resolveVote(prev, 0)).toBe(0);
	});
});

describe('nextLikeCount', () => {
	it('counts likes only', () => {
		expect(nextLikeCount(5, 0, 1)).toBe(6);
		expect(nextLikeCount(5, 1, 0)).toBe(4);
		expect(nextLikeCount(5, 1, -1)).toBe(4);
		expect(nextLikeCount(5, -1, 1)).toBe(6);
	});

	it('leaves the counter alone when no like is involved', () => {
		expect(nextLikeCount(5, 0, -1)).toBe(5);
		expect(nextLikeCount(5, -1, 0)).toBe(5);
		expect(nextLikeCount(5, -1, -1)).toBe(5);
	});

	it('never goes negative when the counter has drifted', () => {
		expect(nextLikeCount(0, 1, 0)).toBe(0);
	});
});
