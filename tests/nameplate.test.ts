import './isolate-data-dir';
import { describe, it, expect } from 'vitest';
import { plateClass, plateDelay, publicUser, xpForLevel } from '../src/lib/server/db';

const account = (nameplate: string, username = 'kaz') => ({
	id: 'u1',
	username,
	email: 'kaz@example.com',
	password: '',
	role: 'User' as const,
	created_at: '2026-01-01T00:00:00.000Z',
	xp: xpForLevel(3),
	level: 3,
	selenite: 10,
	pfp: '',
	banner: '',
	bio: '',
	avatarFrame: '',
	nameplate,
	profileEffect: '',
	title: '',
	isPrivate: false,
	showOnlineStatus: false,
	settings: {},
	badges: [],
	streak: 0,
	last_claim: null,
	email_verified: true
});

describe('equipped plates reach the name', () => {
	it('turns a plate id into the theme class the plate CSS styles', () => {
		expect(plateClass('snowfall')).toBe('rn-th-snowfall');
		expect(plateClass('')).toBe('');
		expect(plateClass(undefined)).toBe('');
	});

	it('gives neighbouring names different animation offsets', () => {
		expect(plateDelay('kaz')).not.toBe(plateDelay('owner'));
		expect(plateDelay('kaz')).toBe(plateDelay('kaz'));
		expect(plateDelay('kaz')).toMatch(/^-\d+ms$/);
		expect(Number(plateDelay('kaz').replace(/[^-]*-|ms/g, ''))).toBeLessThan(4000);
	});

	it('ships the plate class and delay on a public profile', () => {
		const shown = publicUser(account('sakura') as never) as Record<string, unknown>;
		expect(shown.nameplate).toBe('sakura');
		expect(shown.rn_class).toBe('rn-th-sakura');
		expect(shown.rn_delay).toBe(plateDelay('kaz'));
	});

	it('sends no theme class for a member wearing no plate', () => {
		const shown = publicUser(account('') as never) as Record<string, unknown>;
		expect(shown.rn_class).toBe('');
	});
});
