import { createHash, createHmac, randomBytes } from 'node:crypto';

/** Proof-of-work human check: stands in for the upstream Turnstile widget. */
const SECRET = process.env.HUMAN_SECRET ?? 'reanime-human-check';
const DIFFICULTY = 3;
const TTL_MS = 15 * 60 * 1000;

export const challenge = (): { challenge: string; difficulty: number } => ({
        challenge: randomBytes(16).toString('hex'),
        difficulty: DIFFICULTY
});

export const solutionValid = (chal: string, nonce: string): boolean =>
        Boolean(chal && nonce) &&
        createHash('sha256')
                .update(`${chal}:${nonce}`)
                .digest('hex')
                .startsWith('0'.repeat(DIFFICULTY));

const sign = (chal: string, stamp: number) => createHmac('sha256', SECRET).update(`${chal}:${stamp}`).digest('hex');

export const issueToken = (chal: string, now = Date.now()): string => `${now}.${sign(chal, now)}`;

export const tokenValid = (chal: string, token: string, now = Date.now()): boolean => {
        const [stamp, mac] = token.split('.');
        if (!stamp || !mac) return false;
        const age = now - Number(stamp);
        if (!Number.isFinite(age) || age < 0 || age > TTL_MS) return false;
        return sign(chal, Number(stamp)) === mac;
};
