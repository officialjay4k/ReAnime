import { describe, expect, it } from 'vitest';
import { resolveRetryable } from '../src/lib/watch-retry';

describe('resolveRetryable', () => {
	it('does not retry an answer that will not change', () => {
		expect(resolveRetryable(404)).toBe(false);
		expect(resolveRetryable(400)).toBe(false);
		expect(resolveRetryable(410)).toBe(false);
	});

	it('retries a rate limit, a timeout and a server fault', () => {
		expect(resolveRetryable(429)).toBe(true);
		expect(resolveRetryable(0)).toBe(true);
		expect(resolveRetryable(502)).toBe(true);
		expect(resolveRetryable(503)).toBe(true);
	});

	it('retries a success that carried no rows', () => {
		expect(resolveRetryable(200)).toBe(true);
	});
});
