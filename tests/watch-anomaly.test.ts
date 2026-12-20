import { describe, expect, it } from 'vitest';
import { WATCH_RULES, trackCredit } from '../src/lib/server/watch-guard';
import { discordAlert } from '../src/lib/server/alerts';

/**
 * The hourly credit cap. It is measured on the account rather than the session
 * because a session id comes from the episode: a farm that alternates episodes
 * starts fresh every time and would never trip a per-session counter.
 */
describe('hourly credit cap', () => {
	const now = Date.parse('2026-12-20T12:00:00Z');

	it('lets an honest hour through', () => {
		const user: { trust?: Record<string, unknown> | null } = {};
		const { overLimit, creditedInHour } = trackCredit(user, 60 * 60, now);
		expect(creditedInHour).toBe(3600);
		expect(overLimit).toBe(false);
	});

	it('catches an hour that credits more than the cap', () => {
		const user: { trust?: Record<string, unknown> | null } = {};
		trackCredit(user, WATCH_RULES.maxCreditsPerHourSecs, now - 60_000);
		const { overLimit } = trackCredit(user, 120, now);
		expect(overLimit).toBe(true);
	});

	it('forgets credits from more than an hour ago', () => {
		const user: { trust?: Record<string, unknown> | null } = {};
		trackCredit(user, WATCH_RULES.maxCreditsPerHourSecs + 600, now - 3_600_001);
		const { overLimit, creditedInHour } = trackCredit(user, 10, now);
		expect(creditedInHour).toBe(10);
		expect(overLimit).toBe(false);
	});

	it('accumulates across sessions, which is the point', () => {
		const user: { trust?: Record<string, unknown> | null } = {};
		// Four different episodes, 20 minutes each, inside one hour.
		for (let episode = 0; episode < 4; episode++) {
			trackCredit(user, 20 * 60, now - (4 - episode) * 60_000);
		}
		const { overLimit } = trackCredit(user, 0, now);
		expect(overLimit).toBe(true);
	});

	it('does not count a beat that credited nothing', () => {
		const user: { trust?: Record<string, unknown> | null } = {};
		const { creditedInHour } = trackCredit(user, 0, now);
		expect(creditedInHour).toBe(0);
	});
});

describe('discord alerts', () => {
	it('does nothing when no webhook is configured', async () => {
		const previous = process.env.DISCORD_WEBHOOK_URL;
		delete process.env.DISCORD_WEBHOOK_URL;
		try {
			await expect(discordAlert('test', { user: 'someone' })).resolves.toBe(false);
		} finally {
			if (previous !== undefined) process.env.DISCORD_WEBHOOK_URL = previous;
		}
	});
});
