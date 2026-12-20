import { describe, expect, it } from 'vitest';
import { countDrift } from '../e2e/store';

describe('the member count after an e2e run', () => {
	it('is unchanged when every account was deleted', () => {
		expect(countDrift(0, 0)).toEqual({ drift: 0, ok: true });
		expect(countDrift(2, 2).ok).toBe(true);
	});

	it('reports the drift when a run left an account behind', () => {
		expect(countDrift(0, 1)).toEqual({ drift: 1, ok: false });
		expect(countDrift(2, 5)).toEqual({ drift: 3, ok: false });
	});

	it('does not guess when the server reported no number', () => {
		expect(countDrift(null, 3).ok).toBe(true);
		expect(countDrift(0, null).ok).toBe(true);
	});
});
