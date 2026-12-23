import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { createProgressSaver, PROGRESS_THROTTLE_MS, RESUME_THRESHOLD, resumeStart } from '../src/lib/player-v1/progress';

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

	it('writes the first tick immediately and throttles the rest', async () => {
		const { instance, sent } = saver();
		instance.save(12, 1440);
		await vi.runAllTicks();
		expect(sent).toHaveLength(1);
		expect(sent[0]).toMatchObject({ currentTime: 12, duration: 1440, server: 'HD-2' });

		vi.setSystemTime(Date.now() + 1_000);
		instance.save(17, 1440);
		expect(sent).toHaveLength(1);

		vi.setSystemTime(Date.now() + PROGRESS_THROTTLE_MS);
		instance.save(42, 1440);
		expect(sent).toHaveLength(2);
		expect(sent[1].currentTime).toBe(42);
	});

	it('mirrors every tick to the device even when the write is throttled', () => {
		const mirrored: number[] = [];
		const instance = createProgressSaver({
			target,
			resumeAt: () => 0,
			send: async () => undefined,
			mirror: (row) => mirrored.push(row.currentTime)
		});
		instance.save(10, 1440);
		instance.save(11, 1440);
		instance.save(12, 1440);
		expect(mirrored).toEqual([10, 11, 12]);
	});

	it('flushes an immediate save inside the throttle window', () => {
		const { instance, sent } = saver();
		instance.save(30, 1440);
		vi.setSystemTime(Date.now() + 1_000);
		instance.save(31, 1440, true);
		expect(sent.map((r) => r.currentTime)).toEqual([30, 31]);
	});

	it('marks the unload flush as immediate so it can outlive the page', () => {
		const sent: { time: number; immediate: boolean }[] = [];
		const instance = createProgressSaver({
			target,
			resumeAt: () => 0,
			send: async (row, immediate) => {
				sent.push({ time: row.currentTime, immediate });
			}
		});
		instance.save(20, 1440);
		instance.save(21, 1440, true);
		expect(sent).toEqual([
			{ time: 20, immediate: false },
			{ time: 21, immediate: true }
		]);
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

describe('where a stored position drops the playhead', () => {
        it('resumes a position in the middle', () => {
                expect(resumeStart({ currentTime: 640, duration: 1440 })).toBe(640);
        });

        it('starts over when the last session reached the closing stretch', () => {
                const duration = 1440;
                const at = duration * (RESUME_THRESHOLD / 100);
                expect(resumeStart({ currentTime: at, duration })).toBe(0);
                expect(resumeStart({ currentTime: duration - 2, duration })).toBe(0);
        });

        it('keeps the position when the duration is unknown', () => {
                expect(resumeStart({ currentTime: 300 })).toBe(300);
                expect(resumeStart({ currentTime: 300, duration: 0 })).toBe(300);
        });

        it('treats nothing stored as the start of the episode', () => {
                expect(resumeStart(null)).toBe(0);
                expect(resumeStart(undefined)).toBe(0);
                expect(resumeStart({ currentTime: 0, duration: 1440 })).toBe(0);
                expect(resumeStart({ currentTime: Number.NaN, duration: 1440 })).toBe(0);
        });
});
