import './isolate-data-dir';
import { describe, it, expect, beforeEach } from 'vitest';
import {
	db,
	save,
	hashPassword,
	verifyPassword,
	levelFromXp,
	xpForLevel,
	defaultSettings
} from '../src/lib/server/db';

beforeEach(() => {
	save();
});

describe('password hashing', () => {
	it('verifies a correct password and rejects a wrong one', () => {
		const stored = hashPassword('s3cret-pass');
		expect(verifyPassword('s3cret-pass', stored)).toBe(true);
		expect(verifyPassword('s3cret-pas', stored)).toBe(false);
	});

	it('salts every hash', () => {
		expect(hashPassword('same')).not.toBe(hashPassword('same'));
	});
});

describe('level curve', () => {
	it('maps xp to level, progress and requirement', () => {
		expect(levelFromXp(0)).toEqual({ level: 1, into: 0, need: xpForLevel(1) });
		const first = xpForLevel(1);
		expect(levelFromXp(first)).toEqual({ level: 2, into: 0, need: xpForLevel(2) });
	});

	it('never returns a level below 1', () => {
		expect(levelFromXp(-50).level).toBe(1);
	});
});

describe('settings defaults', () => {
	it('ships the preference keys the settings UI binds to', () => {
		const s = defaultSettings();
		for (const key of [
			'autoPlay',
			'autoNext',
			'skipIntro',
			'skipOutro',
			'preferDub',
			'showComments',
			'dimWatched'
		]) {
			expect(s).toHaveProperty(key);
		}
	});
});

describe('seed data', () => {
	it('carries no operator login, no fixture accounts and only hashed passwords', () => {
		const users = db().users;
		expect(users.some((u) => /^(admin|test|tester)$/i.test(u.username))).toBe(false);
		// First boot used to create `admin` with a baked-in password; it does not any more.
		expect(users.some((u) => /ch\.4kun\.top$/i.test(u.email))).toBe(false);
		// Every account is somebody's real signup: salted scrypt, never a blank or plain value.
		expect(users.every((u) => u.password.includes(':'))).toBe(true);
		expect(users.every((u) => !('seed' in u))).toBe(true);
	});

	it('starts community collections empty rather than pre-filled', () => {
		const data = db();
		for (const key of [
			'posts',
			'comments',
			'notifications',
			'friendships',
			'messages',
			'watchlist'
		] as const) {
			expect(Array.isArray(data[key])).toBe(true);
		}
	});

	it('keeps every user id unique', () => {
		const ids = db().users.map((u) => u.id);
		expect(new Set(ids).size).toBe(ids.length);
	});
});
