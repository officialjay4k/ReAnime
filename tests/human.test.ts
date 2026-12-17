import { createHash } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { challenge, solutionValid, issueToken, tokenValid } from '../src/lib/server/human';

const solve = (chal: string, difficulty: number) => {
        const prefix = '0'.repeat(difficulty);
        for (let nonce = 0; nonce < 1_000_000; nonce++) {
                const digest = createHash('sha256').update(`${chal}:${nonce}`).digest('hex');
                if (digest.startsWith(prefix)) return String(nonce);
        }
        throw new Error('no solution');
};

describe('human check', () => {
        it('accepts a solved challenge and rejects a wrong nonce', () => {
                const { challenge: chal, difficulty } = challenge();
                const nonce = solve(chal, difficulty);
                expect(solutionValid(chal, nonce)).toBe(true);
                expect(solutionValid(chal, `${nonce}1`)).toBe(false);
                expect(solutionValid('', nonce)).toBe(false);
        });

        it('signs tokens that verify against their own challenge only', () => {
                const { challenge: a, difficulty } = challenge();
                const { challenge: b } = challenge();
                const token = issueToken(a);
                expect(tokenValid(a, token)).toBe(true);
                expect(tokenValid(b, token)).toBe(false);
                expect(tokenValid(a, 'garbage')).toBe(false);
        });

        it('expires tokens after fifteen minutes', () => {
                const { challenge: chal } = challenge();
                const issued = Date.now();
                const token = issueToken(chal, issued);
                expect(tokenValid(chal, token, issued + 60_000)).toBe(true);
                expect(tokenValid(chal, token, issued + 16 * 60_000)).toBe(false);
                expect(tokenValid(chal, token, issued - 1000)).toBe(false);
        });
});
