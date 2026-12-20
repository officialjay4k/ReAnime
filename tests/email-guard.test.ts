import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { isThrowawayEmail } from '../src/lib/server/email-guard';

describe('isThrowawayEmail', () => {
	// The suite-wide setup lets fixtures sign up with `@example.test`, so these
	// cases take that opt-out away to see the rule production applies.
	beforeEach(() => {
		delete process.env.ALLOW_TEST_EMAILS;
	});
	afterEach(() => {
		process.env.ALLOW_TEST_EMAILS = '1';
	});

	it('rejects the reserved domains a probe reaches for', () => {
		for (const email of [
			'probe1@example.com',
			'perf-desktop@example.test',
			'qa-x@example.org',
			'e2e@example.net',
			'x@foo.invalid',
			'x@box.localhost',
			'x@svc.local'
		]) {
			expect(isThrowawayEmail(email), email).toBe(true);
		}
	});

	it('rejects disposable inboxes', () => {
		expect(isThrowawayEmail('someone@mailinator.com')).toBe(true);
		expect(isThrowawayEmail('Someone@YOPMAIL.com')).toBe(true);
	});

	it('accepts ordinary addresses', () => {
		for (const email of ['itzjay4kyt@gmail.com', 'a.b+tag@proton.me', 'x@example.dev']) {
			expect(isThrowawayEmail(email), email).toBe(false);
		}
	});

	it('does not fire on a missing domain', () => {
		expect(isThrowawayEmail('')).toBe(false);
		expect(isThrowawayEmail('nope')).toBe(false);
	});

	it('stands down when the local test server opts in', () => {
		process.env.ALLOW_TEST_EMAILS = '1';
		expect(isThrowawayEmail('perf-desktop@example.test')).toBe(false);
	});
});
