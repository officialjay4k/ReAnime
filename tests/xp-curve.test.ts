import './isolate-data-dir';
import { describe, expect, it } from 'vitest';
import {
	MAX_LEVEL,
	MAX_XP,
	TIERS,
	XP_DISPLAY_SCALE,
	XP_TO_LEVEL_CAP,
	levelFromXp,
	tierFor,
	xpForLevel,
	xpFraction,
	xpPastCap
} from '../src/lib/server/db';

// Numbers here are lifted from the upstream XP module: cost(l) = 20 + round(2.4l),
// with 100,000 charged at level 80 and nothing after it, a level cap of 100 and a
// bar capped at 9,999,999 displayed XP (real XP × 100).

describe('xp curve', () => {
	it('charges the documented cost per level', () => {
		expect(xpForLevel(1)).toBe(22);
		expect(xpForLevel(2)).toBe(25);
		expect(xpForLevel(10)).toBe(44);
		expect(xpForLevel(50)).toBe(140);
		expect(xpForLevel(79)).toBe(210);
		expect(xpForLevel(80)).toBe(100_000);
		expect(xpForLevel(81)).toBe(0);
		expect(xpForLevel(100)).toBe(0);
	});

	it('sums every level below the cap into the cap total', () => {
		let manual = 0;
		for (let level = 1; level < MAX_LEVEL; level += 1) manual += xpForLevel(level);
		expect(XP_TO_LEVEL_CAP).toBe(manual);
		expect(XP_TO_LEVEL_CAP).toBe(109_164);
	});

	it('walks levels with the curve and stops at the cap', () => {
		expect(levelFromXp(0)).toEqual({ level: 1, into: 0, need: 22 });
		expect(levelFromXp(21)).toEqual({ level: 1, into: 21, need: 22 });
		expect(levelFromXp(22)).toEqual({ level: 2, into: 0, need: 25 });
		const capped = levelFromXp(XP_TO_LEVEL_CAP + 5_000);
		expect(capped.level).toBe(MAX_LEVEL);
		expect(capped.need).toBe(0);
	});

	it('reproduces the thresholds the guide publishes', () => {
		const threshold = (level: number): number => {
			let total = 0;
			for (let l = 1; l < level; l += 1) total += xpForLevel(l);
			return total * XP_DISPLAY_SCALE;
		};
		expect(threshold(2)).toBe(2_200);
		expect(threshold(10)).toBe(28_800);
		expect(threshold(20)).toBe(83_600);
		expect(threshold(30)).toBe(162_400);
		expect(threshold(40)).toBe(265_200);
		expect(threshold(50)).toBe(392_000);
		expect(threshold(60)).toBe(542_800);
		expect(threshold(70)).toBe(717_600);
		expect(threshold(80)).toBe(916_400);
		expect(threshold(100)).toBe(10_916_400);
	});

	it('keeps XP earned past the cap out of the bar', () => {
		expect(xpPastCap(XP_TO_LEVEL_CAP - 1)).toBe(0);
		expect(xpPastCap(XP_TO_LEVEL_CAP + 400)).toBe(400);
	});

	it('caps the progress fraction at one', () => {
		expect(xpFraction(0)).toBe(0);
		expect(xpFraction(MAX_XP / XP_DISPLAY_SCALE)).toBe(1);
		expect(xpFraction(MAX_XP)).toBe(1);
		expect(xpFraction(1_000)).toBeCloseTo((1_000 * XP_DISPLAY_SCALE) / MAX_XP, 10);
	});
});

describe('rank thresholds', () => {
	const boundary: Array<[number, string]> = [
		[1, 'basic'],
		[9, 'basic'],
		[10, 'bronze'],
		[19, 'bronze'],
		[20, 'silver'],
		[30, 'gold'],
		[40, 'platinum'],
		[50, 'emerald'],
		[60, 'ruby'],
		[70, 'diamond'],
		[79, 'diamond'],
		[80, 'radiant'],
		[99, 'radiant'],
		[100, 'eternal']
	];

	it('switches rank exactly at the upstream boundaries', () => {
		for (const [level, id] of boundary) expect(tierFor(level).id).toBe(id);
	});

	it('carries the upstream rank colours', () => {
		const colours = TIERS.map((tier) => [tier.id, tier.colorHex]);
		expect(colours).toEqual([
			['basic', '#a3e635'],
			['bronze', '#f97316'],
			['silver', '#06b6d4'],
			['gold', '#eab308'],
			['platinum', '#14b8a6'],
			['emerald', '#10b981'],
			['ruby', '#ef4444'],
			['diamond', '#d946ef'],
			['radiant', '#fbbf24'],
			['eternal', '#dbeafe']
		]);
	});
});
