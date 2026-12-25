import './isolate-data-dir';
import { describe, it, expect } from 'vitest';
import { db, plateClass, plateDelay, publicUser, xpForLevel } from '../src/lib/server/db';
import { NAMEPLATES, bandFor, nameplate, platePhase, waveCount } from '../src/lib/nameplates';
import { TIERS } from '../src/lib/tier';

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
		const store = db();
		store.shop_claims ??= [];
		if (!store.shop_claims.some((c) => c.user_id === 'u1' && c.item_id === 'sakura')) {
			store.shop_claims.push({ user_id: 'u1', item_id: 'sakura', at: new Date().toISOString() });
		}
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

describe('the browser-side nameplate rules', () => {
	it('carries every plate the reference ships', () => {
		expect(NAMEPLATES).toHaveLength(26);
		expect(nameplate('fallen')?.name).toBe('Fallen Angel');
		expect(nameplate('nebula')?.color).toBe('#c084fc');
		expect(nameplate('nope')).toBeUndefined();
	});

	it('infers the band from the tier when no plate is worn', () => {
		expect(bandFor('basic')).toBe('plain');
		expect(bandFor('gold')).toBe('molten');
		expect(bandFor('diamond')).toBe('molten');
		expect(bandFor('radiant')).toBe('drift');
		expect(waveCount('plain', false)).toBe(1);
		expect(waveCount('molten', false)).toBe(2);
		expect(waveCount('drift', false)).toBe(3);
		expect(waveCount('plain', true)).toBe(0);
	});

	it('lets a worn plate override the tier', () => {
		expect(bandFor('basic', 'ember')).toBe('molten');
		expect(bandFor('ruby', 'matcha')).toBe('plain');
		expect(bandFor('bronze', 'aurora')).toBe('drift');
	});

	it('phases every name on the reference 25 ms grid', () => {
		for (const name of ['J5rdyn', 'owner', 'a', 'x'.repeat(40)]) {
			const ms = Number(platePhase(name).slice(1, -2));
			expect(platePhase(name)).toMatch(/^-\d+ms$/);
			expect(ms % 25).toBe(0);
			expect(ms).toBeLessThan(4000);
			expect(platePhase(name)).toBe(platePhase(name));
		}
		expect(platePhase('J5rdyn')).not.toBe(platePhase('owner'));
		expect(platePhase('J5rdyn', true)).toBe('-0ms');
	});

	it('gives basic the lime the green dot is drawn with', () => {
		expect(TIERS.basic.colorHex).toBe('#a3e635');
	});
});
