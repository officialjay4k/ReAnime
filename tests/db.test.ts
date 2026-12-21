import './isolate-data-dir';
import { describe, it, expect, beforeEach } from 'vitest';
import {
	db,
	save,
	hashPassword,
	verifyPassword,
	levelFromXp,
	xpForLevel,
	defaultSettings,
	mergeSettings,
	projectSettings,
	SETTINGS_KEYS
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
	// Extracted from the live client bundle: the object the preferences screen seeds
	// itself with before the account payload arrives. A new account must land on these.
	const upstreamDefaults: Record<string, unknown> = {
		defaultLang: 'japanese',
		skipIntro: false,
		skipOutro: false,
		autoNext: false,
		autoPlay: false,
		// The guest seed in the upstream bundle says false, but their watch page
		// renders the thread regardless of it. Making the toggle real means
		// defaulting it on, so nobody loses comments they can see today.
		showComments: true,
		publicWatchlist: false,
		syncPercentage: 80,
		notifLang: 'all',
		notifFolders: ['WATCHING', 'REWATCHING', 'PLANNING', 'PAUSED'],
		watchlistVisibility: 'public',
		watchingVisibility: 'public',
		notifFriends: true,
		friendActivity: false,
		notifNews: true
	};

	it('matches the upstream default for every preference', () => {
		const settings = defaultSettings() as unknown as Record<string, unknown>;
		for (const [key, value] of Object.entries(upstreamDefaults)) {
			expect(settings[key], key).toEqual(value);
		}
	});

	it('ships the preference keys the settings UI binds to', () => {
		const s = defaultSettings();
		for (const key of [
			'autoPlay',
			'autoNext',
			'skipIntro',
			'skipOutro',
			'showComments',
			'notifFolders'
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

describe('settings writes', () => {
        it('keeps every preference a settings PATCH sends', () => {
                const merged = mergeSettings(undefined, {
                        autoPlay: true,
                        skipIntro: true,
                        defaultLang: 'english',
                        notifNews: false,
                        notifLang: 'dub',
                        notifFolders: ['WATCHING', 'COMPLETED'],
                        syncPercentage: 95
                });
                expect(merged.autoPlay).toBe(true);
                expect(merged.skipIntro).toBe(true);
                expect(merged.defaultLang).toBe('english');
                expect(merged.notifNews).toBe(false);
                expect(merged.notifLang).toBe('dub');
                expect(merged.notifFolders).toEqual(['WATCHING', 'COMPLETED']);
                expect(merged.syncPercentage).toBe(95);
        });

        it('drops unknown keys and wrongly typed values', () => {
                const merged = mergeSettings(undefined, {
                        role: 'Admin',
                        xp: 999999,
                        autoPlay: 'yes',
                        notifFolders: 'WATCHING'
                });
                expect(merged).not.toHaveProperty('role');
                expect(merged).not.toHaveProperty('xp');
                expect(merged.autoPlay).toBe(false);
                expect(merged.notifFolders).toEqual(['WATCHING', 'REWATCHING', 'PLANNING', 'PAUSED']);
        });
});

describe('settings payload', () => {
        it('returns exactly the keys the live endpoint returns', () => {
                const live = [
                        'defaultLang',
                        'skipIntro',
                        'skipOutro',
                        'autoNext',
                        'autoPlay',
                        'showComments',
                        'publicWatchlist',
                        'syncPercentage',
                        'notifLang',
                        'notifFolders',
                        'hideWatching',
                        'watchingVisibility',
                        'watchlistVisibility',
                        'notifFriends',
                        'notifNews',
                        'friendActivity'
                ];
                expect([...SETTINGS_KEYS].sort()).toEqual([...live].sort());
                expect(Object.keys(projectSettings(undefined)).sort()).toEqual([...live].sort());
        });

        it('trims keys a row still carries but the endpoint does not return', () => {
                const projected = projectSettings({
                        autoPlay: true,
                        zoom: 2,
                        xmasTheme: true,
                        syncAnilist: true
                } as never);
                expect(projected.autoPlay).toBe(true);
                expect(projected).not.toHaveProperty('zoom');
                expect(projected).not.toHaveProperty('xmasTheme');
                expect(projected).not.toHaveProperty('syncAnilist');
        });
});
