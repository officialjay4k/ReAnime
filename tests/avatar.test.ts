import './isolate-data-dir';
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, it, expect } from 'vitest';
import { DEFAULT_AVATAR, avatarOf } from '../src/lib/avatar';
import { publicUser, selfUser, xpForLevel } from '../src/lib/server/db';

const account = (pfp: string) => ({
	id: 'u1',
	username: 'kaz',
	email: 'kaz@example.com',
	password: '',
	role: 'User' as const,
	created_at: '2026-01-01T00:00:00.000Z',
	xp: xpForLevel(3),
	level: 3,
	selenite: 10,
	pfp,
	banner: '',
	bio: '',
	avatarFrame: '',
	nameplate: '',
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

describe('avatarOf', () => {
	it('falls back to the mascot when the account has no picture', () => {
		expect(avatarOf(null)).toBe(DEFAULT_AVATAR);
		expect(avatarOf(undefined)).toBe(DEFAULT_AVATAR);
		expect(avatarOf({ pfp: '' })).toBe(DEFAULT_AVATAR);
		expect(avatarOf({ pfp: '   ' })).toBe(DEFAULT_AVATAR);
	});

	it('returns the stored picture untouched', () => {
		expect(avatarOf({ pfp: 'https://cdn.example/kaz.png' })).toBe('https://cdn.example/kaz.png');
	});
});

describe('a profile always carries something to render', () => {
	it('keeps pfp empty but fills avatar', () => {
		const shown = publicUser(account('') as never) as Record<string, unknown>;
		expect(shown.pfp).toBe('');
		expect(shown.avatar).toBe(DEFAULT_AVATAR);
	});

	it('serves a stored picture from its own cacheable route', () => {
		const shown = publicUser(account('/pics/kaz.jpg') as never) as Record<string, unknown>;
		// `pfp` stays the stored value; `avatar` is the URL a list renders, which is one
		// small cacheable request instead of a base64 blob repeated in every row.
		expect(shown.pfp).toBe('/pics/kaz.jpg');
		expect(shown.avatar).toBe('/api/v1/avatar/u1');
	});

	it('gives the owner their own profile the same avatar', () => {
		const mine = selfUser(account('') as never) as Record<string, unknown>;
		expect(mine.avatar).toBe(DEFAULT_AVATAR);
		expect(mine.email).toBe('kaz@example.com');
	});
});

describe('every avatar fallback points at a file we ship', () => {
	const walk = (dir: string): string[] =>
		readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
			const full = join(dir, entry.name);
			return entry.isDirectory() ? walk(full) : full.endsWith('.svelte') ? [full] : [];
		});

	it('the shared default is the mascot on disk', () => {
		expect(DEFAULT_AVATAR).toBe('/rover.jpg');
		expect(existsSync(join(process.cwd(), 'static', DEFAULT_AVATAR))).toBe(true);
	});

	it('no template falls back to a missing image', () => {
		// Templates predate the helper and inline `|| '/file.jpg'`; this keeps those
		// literals honest without rewriting thirty call sites.
		const missing = walk(join(process.cwd(), 'src'))
			.flatMap((file) => {
				const text = readFileSync(file, 'utf8');
				return [...text.matchAll(/\|\|\s*'(\/[\w./-]+\.(?:jpg|jpeg|png|webp|gif|svg))'/g)].map(
					([, path]) => ({ file, path })
				);
			})
			.filter(({ path }) => !existsSync(join(process.cwd(), 'static', path)))
			.map(({ file, path }) => `${file}: ${path}`);
		expect(missing).toEqual([]);
	});
});
