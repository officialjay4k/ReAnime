import { describe, expect, it } from 'vitest';
import { canWritePartial, type Delta } from '../src/lib/server/db';

const delta = (collections: string[], top: string[] = []): Delta => ({
	collections: Object.fromEntries(collections.map((c) => [c, { upsert: [], remove: [] }])),
	top: Object.fromEntries(top.map((t) => [t, 1])),
	empty: false
});

describe('partial writes', () => {
	it('sends one hot collection on its own', () => {
		expect(canWritePartial(delta(['chat']))).toBe(true);
		expect(canWritePartial(delta(['votes']))).toBe(true);
		expect(canWritePartial(delta(['watch_sessions']))).toBe(true);
	});

	it('falls back to the whole document when more than one collection moved', () => {
		expect(canWritePartial(delta(['chat', 'votes']))).toBe(false);
	});

	it('falls back when a top-level value moved', () => {
		expect(canWritePartial(delta(['chat'], ['site']))).toBe(false);
	});

	it('falls back for collections whose traffic does not justify it', () => {
		expect(canWritePartial(delta(['users']))).toBe(false);
		expect(canWritePartial(delta(['anime']))).toBe(false);
	});

	it('treats an empty delta as nothing to write', () => {
		expect(canWritePartial(delta([]))).toBe(false);
	});
});
