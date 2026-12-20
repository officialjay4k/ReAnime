import { describe, expect, it } from 'vitest';
import { animeOfTarget, commentTargetId } from '../src/lib/server/comment-key';

describe('commentTargetId', () => {
	it('files an episode comment where the episode list reads it', () => {
		expect(commentTargetId('episode', 'one-piece-xamk74', 1)).toBe('one-piece-xamk74:1');
		expect(commentTargetId('episode', 'one-piece-xamk74', '1164')).toBe('one-piece-xamk74:1164');
	});

	it('leaves an already-composed key alone', () => {
		expect(commentTargetId('episode', 'one-piece-xamk74:1', 1)).toBe('one-piece-xamk74:1');
		expect(commentTargetId('episode', 'one-piece-xamk74:7', 3)).toBe('one-piece-xamk74:7');
	});

	it('keeps show-level comments off the episode namespace', () => {
		expect(commentTargetId('anime', 'one-piece-xamk74', 1)).toBe('one-piece-xamk74');
		expect(commentTargetId('anime', 'one-piece-xamk74', null)).toBe('one-piece-xamk74');
		expect(commentTargetId('post', 'abc123', 4)).toBe('abc123');
		expect(commentTargetId('news', 'winter-lineup', undefined)).toBe('winter-lineup');
	});

	it('falls back to the bare id when no episode was named', () => {
		expect(commentTargetId('episode', 'one-piece-xamk74', '')).toBe('one-piece-xamk74');
		expect(commentTargetId('episode', 'one-piece-xamk74', null)).toBe('one-piece-xamk74');
	});
});

describe('animeOfTarget', () => {
	it('strips the episode so watchlist notices reach the right show', () => {
		expect(animeOfTarget('one-piece-xamk74:1164')).toBe('one-piece-xamk74');
		expect(animeOfTarget('one-piece-xamk74')).toBe('one-piece-xamk74');
	});
});
