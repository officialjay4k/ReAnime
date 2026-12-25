import { describe, expect, it } from 'vitest';
import { WATCH_RULES, creditBeat, newSession } from '../src/lib/server/watch-guard';

describe('CloudHub watch credits', () => {
it('pays the v1 rate for each verified minute', () => {
const start = Date.UTC(2026, 11, 25, 0, 0, 0);
const session = newSession(
{ sub: 'u1', anime: 'a1', episode: '1', iat: Math.floor(start / 1000), exp: Math.floor(start / 1000) + 3600, nonce: 'n' },
start
);
const result = creditBeat(session, start + 61_000);
expect(result.credited).toBeGreaterThanOrEqual(60);
expect(result.session.minutes.length).toBeGreaterThanOrEqual(1);
expect(WATCH_RULES.creditsPerMinute).toBe(0.3333);
});
});
