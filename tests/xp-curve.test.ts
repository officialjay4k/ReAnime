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

// Numbers here are CloudHub v1's own: cost(L) = 1000 + 5·L² summed to the level,
// a level cap of 80 and 948,395 XP to Legend. `xpForLevel(level)` is the cost of
// one level (level → level+1); the cumulative total is what `levelFromXp` walks.

describe('xp curve', () => {
        it('charges the documented cost per level', () => {
                expect(xpForLevel(1)).toBe(1020);
                expect(xpForLevel(2)).toBe(1045);
                expect(xpForLevel(10)).toBe(1605);
                expect(xpForLevel(50)).toBe(14005);
                expect(xpForLevel(79)).toBe(33000);
                expect(xpForLevel(80)).toBe(0);
                expect(xpForLevel(81)).toBe(0);
        });

        it('sums every level below the cap into the cap total', () => {
                let manual = 0;
                for (let level = 1; level < MAX_LEVEL; level += 1) manual += xpForLevel(level);
                expect(XP_TO_LEVEL_CAP).toBe(manual);
                expect(XP_TO_LEVEL_CAP).toBe(948_395);
        });

        it('walks levels with the curve and stops at the cap', () => {
                expect(levelFromXp(0)).toEqual({ level: 1, into: 0, need: 1020 });
                expect(levelFromXp(1019)).toEqual({ level: 1, into: 1019, need: 1020 });
                expect(levelFromXp(1020)).toEqual({ level: 2, into: 0, need: 1045 });
                const capped = levelFromXp(XP_TO_LEVEL_CAP + 5_000);
                expect(capped.level).toBe(MAX_LEVEL);
                expect(capped.need).toBe(0);
        });

        it('reproduces the cumulative thresholds', () => {
                const threshold = (level: number): number => {
                        let total = 0;
                        for (let l = 1; l < level; l += 1) total += xpForLevel(l);
                        return total * XP_DISPLAY_SCALE;
                };
                expect(threshold(2)).toBe(1_020);
                expect(threshold(10)).toBe(10_920);
                expect(threshold(20)).toBe(33_345);
                expect(threshold(30)).toBe(76_270);
                expect(threshold(40)).toBe(149_695);
                expect(threshold(50)).toBe(263_620);
                expect(threshold(60)).toBe(428_045);
                expect(threshold(70)).toBe(652_970);
                expect(threshold(80)).toBe(948_395);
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
                [80, 'legend'],
                [99, 'legend']
        ];

        it('switches rank exactly at the v1 boundaries', () => {
                for (const [level, id] of boundary) expect(tierFor(level).id).toBe(id);
        });

        it('carries the v1 rank colours', () => {
                const colours = TIERS.map((tier) => [tier.id, tier.colorHex]);
                expect(colours).toEqual([
                        ['basic', '#9CA3AF'],
                        ['bronze', '#B08D57'],
                        ['silver', '#C7CDD4'],
                        ['gold', '#D4AF37'],
                        ['platinum', '#E5E4E2'],
                        ['emerald', '#2FBF71'],
                        ['ruby', '#E0115F'],
                        ['diamond', '#7DD3FC'],
                        ['legend', '#F5D061']
                ]);
        });
});
