import { describe, expect, it } from 'vitest';
import { publicUser } from '../src/lib/server/db';

const user = (extra: Record<string, unknown> = {}) =>
	({
		id: 'u1',
		username: 'perfprobe',
		display_name: '',
		bio: '',
		...extra
	}) as never;

describe('publicUser', () => {
	it('shows the display name a member chose', () => {
		const out = publicUser(user({ display_name: 'Probe Renamed' }));
		expect(out.displayName).toBe('Probe Renamed');
		expect(out.name).toBe('Probe Renamed');
	});

	it('falls back to the username when no display name is set', () => {
		const out = publicUser(user());
		expect(out.displayName).toBe('perfprobe');
		expect(out.name).toBe('perfprobe');
	});

	it('keeps the username in its own field either way', () => {
		expect(publicUser(user({ display_name: 'Renamed' })).username).toBe('perfprobe');
	});
});
