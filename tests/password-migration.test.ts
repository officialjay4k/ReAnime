import { describe, expect, it } from 'vitest';
import { hashSync } from 'bcryptjs';
import { hashPassword, isLegacyPasswordHash, verifyPassword } from '$lib/server/db';

describe('legacy CloudHub passwords', () => {
it('verifies a v1 bcrypt hash', () => {
const legacy = hashSync('correct horse battery staple', 10);
expect(isLegacyPasswordHash(legacy)).toBe(true);
expect(verifyPassword('correct horse battery staple', legacy)).toBe(true);
expect(verifyPassword('wrong', legacy)).toBe(false);
});

it('keeps the local format working', () => {
const local = hashPassword('local password');
expect(isLegacyPasswordHash(local)).toBe(false);
expect(verifyPassword('local password', local)).toBe(true);
});
});
