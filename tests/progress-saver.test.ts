import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { createProgressSaver, PROGRESS_THROTTLE_MS } from '../src/lib/player-v1/progress';

const target = () => ({
	animeId: 'attack-on-titan-p9y2p9',
	episodeId: 1,
	server: 'HD-2',
	language: 'sub' as const
});

function saver(resumeAt = 0) {
	const sent: any[] = [];
	const instance = createProgressSaver({
		target,
		resumeAt: () => resumeAt,
		send: async (row) => {
			sent.push(row);
		}
	});
	return { instance, sent };
}

describe('createProgressSaver', () => {
	beforeEach(() => {
		vi.useFakeTimers();
		vi.setSystemTime(new Date('2026-01-01T00:00:00Z'));
	});

	afterEach(() => {
		vi.useRealTimers();
	});

	it('writes the first tick immediately and throttles the next 30 s', async () => {
		const { instance, sent } = saver();
		instance.save(12, 1440);
		await vi.runAllTicks();
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ currentTime: 12, duration: 1440, server: 'HD-2' });

		vi.setSystemTime(Date.now() + 5_000);
		instance.save(17, 1440);
		expect(sent).toHaveLength(1);

		vi.setSystemTime(Date.now() + PROGRESS_THROTTLE_MS);
		instance.save(42, 1440);
		expect(sent).toHaveLength(2);
		expect(sent[1].currentTime).toBe(42);
	});

	it('flushes an immediate save inside the throttle window', () => {
		const { instance, sent } = saver();
		instance.save(30, 1440);
		vi.setSystemTime(Date.now() + 1_000);
		instance.save(31, 1440, true);
		expect(sent.map((r) => r.currentTime)).toEqual([30, 31]);
	});

	it('never writes 0 over a resume point', () => {
		const { instance, sent } = saver(640);
		instance.save(0, 1440);
		instance.save(0, 1440, true);
		expect(sent).toHaveLength(0);

		instance.save(641, 1440);
		expect(sent).toHaveLength(1);
	});

	it('drops the write when no episode is resolved yet', () => {
		const sent: any[] = [];
		const instance = createProgressSaver({
			target: () => null,
			resumeAt: () => 0,
			send: async (row) => {
				sent.push(row);
			}
		});
		instance.save(9, 1440);
		expect(sent).toHaveLength(0);
	});

	it('keeps saving after a rejected write', async () => {
		const sent: any[] = [];
		let fail = true;
		const instance = createProgressSaver({
			target,
			resumeAt: () => 0,
			send: async (row) => {
				if (fail) throw new Error('offline');
				sent.push(row);
			}
		});
		instance.save(10, 1440);
		await vi.runAllTicks();
		fail = false;
		vi.setSystemTime(Date.now() + PROGRESS_THROTTLE_MS);
		instance.save(50, 1440);
		await vi.runAllTicks();
		expect(sent).toHaveLength(1);
	});
});
