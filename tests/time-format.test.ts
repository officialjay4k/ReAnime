import { describe, expect, it } from 'vitest';
import {
	etClock,
	etDate,
	etDateTime,
	etStamp,
	etTime,
	etWeekday,
	etZone
} from '../src/lib/format/time';

const CLOCK = /^\d{1,2}:\d{2} (AM|PM)$/;
const CLOCK_ZONE = /^\d{1,2}:\d{2} (AM|PM) (EST|EDT)$/;

describe('eastern time formatting', () => {
	it('renders winter instants as EST and summer instants as EDT', () => {
		expect(etTime('2026-01-15T22:41:00Z')).toBe('5:41 PM EST');
		expect(etTime('2026-07-15T21:41:00Z')).toBe('5:41 PM EDT');
		expect(etZone('2026-03-01T12:00:00Z')).toBe('EST');
		expect(etZone('2026-11-01T12:00:00Z')).toBe('EST');
		expect(etZone('2026-06-01T12:00:00Z')).toBe('EDT');
	});

	it('never emits a 24-hour clock', () => {
		for (let hour = 0; hour < 24; hour += 1) {
			const stamp = new Date(Date.UTC(2026, 0, 15, hour, 5));
			expect(etClock(stamp)).toMatch(CLOCK);
			expect(etTime(stamp)).toMatch(CLOCK_ZONE);
			expect(etClock(stamp)).not.toMatch(/^(1[3-9]|2[0-3]):/);
		}
	});

	it('uses 12-hour midnight and noon labels', () => {
		expect(etClock('2026-01-16T05:00:00Z')).toBe('12:00 AM');
		expect(etClock('2026-01-16T17:00:00Z')).toBe('12:00 PM');
		expect(etClock('2026-01-16T09:05:00Z')).toBe('4:05 AM');
	});

	it('rolls the calendar day over at Eastern midnight, not UTC midnight', () => {
		expect(etDate('2026-12-19T03:30:00Z')).toBe('Dec 18, 2026');
		expect(etDate('2026-12-19T05:30:00Z')).toBe('Dec 19, 2026');
	});

	it('composes dates with an Eastern clock', () => {
		expect(etDateTime('2026-12-19T02:41:00Z')).toBe('Dec 18, 2026, 9:41 PM EST');
		expect(etStamp('2026-12-18T23:41:00Z')).toBe('2026/12/18 6:41:00 PM EST');
		expect(etWeekday('2026-12-18T23:41:00Z')).toBe('Friday, December 18');
	});
});
