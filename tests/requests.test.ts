import { describe, expect, it } from 'vitest';

import { availability, isUnreleased } from '../src/lib/server/availability';
import { shortId } from '../src/lib/server/requests';

describe('availability', () => {
	it('is watchable once an episode is playable', () => {
		expect(availability({ status: 'Finished', subbed: 25, dubbed: 25 })).toEqual({
			canWatch: true,
			canRequest: false,
			upcoming: false
		});
	});

	it('is requestable when released without a playable episode', () => {
		expect(availability({ status: 'Cancelled', subbed: 0, dubbed: 0 })).toEqual({
			canWatch: false,
			canRequest: true,
			upcoming: false
		});
	});

	it('is upcoming, never requestable, before release', () => {
		expect(availability({ status: 'Not Yet Released', subbed: 0, dubbed: 0 })).toEqual({
			canWatch: false,
			canRequest: false,
			upcoming: true
		});
	});

	it('reads the upstream enum spelling too', () => {
		expect(isUnreleased('NOT_YET_RELEASED')).toBe(true);
		expect(isUnreleased('Releasing')).toBe(false);
	});
});

describe('shortId', () => {
	it('is the trailing token of the slug, which is what the API returns', () => {
		expect(shortId('ten-count-8bsw3z')).toBe('8bsw3z');
		expect(shortId('8bsw3z')).toBe('8bsw3z');
	});
});
