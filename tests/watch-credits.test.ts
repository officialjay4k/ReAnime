import { describe, expect, it } from 'vitest';
import { WATCH_RULES, creditBeat, newSession } from '../src/lib/server/watch-guard';

describe('CloudHub watch credits', () => {
it('pays the v1 rate for verified minutes across real heartbeats', () => {
const start = Date.UTC(2026, 11, 25, 0, 0, 0);
const session = newSession(
{ sub: 'u1', anime: 'a1', episode: '1', iat: Math.floor(start / 1000), exp: Math.floor(start / 1000) + 3600, nonce: 'n' },
start
);
const first = creditBeat(session, start + 45_000);
expect(first.credited).toBe(45);
const second = creditBeat(first.session, start + 90_000);
expect(second.credited).toBe(45);
expect(second.session.minutes.length).toBeGreaterThanOrEqual(2);
expect(WATCH_RULES.creditsPerMinute).toBe(0.3333);
});
});
