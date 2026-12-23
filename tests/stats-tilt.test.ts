import { describe, expect, it } from 'vitest';
import { tiltAngles, tiltTransform } from '../src/lib/stats-tilt';

describe('profile stats card tilt', () => {
        it('leans toward the pointer: left of centre turns the card positive on Y', () => {
                expect(tiltAngles(-0.45, 0).y).toBeCloseTo(8.1, 1);
                expect(tiltAngles(0.45, 0).y).toBeCloseTo(-8.1, 1);
        });

        it('splits the axes the way the reference matrix does: 8.10deg Y, 1.14deg X at 45%', () => {
                const topLeft = tiltAngles(-0.45, -0.45);
                expect(topLeft.y).toBeCloseTo(8.1, 1);
                expect(topLeft.x).toBeCloseTo(1.125, 2);
        });

        it('is flat at the centre and keeps the flip on the Y axis', () => {
                expect(Math.abs(tiltAngles(0, 0).x)).toBe(0);
                expect(Math.abs(tiltAngles(0, 0).y)).toBe(0);
                expect(tiltTransform(true, 0, 0)).toBe('rotateX(0deg) rotateY(180deg)');
        });

        it('composes as rotateX then rotateY, the order the reference matrix implies', () => {
                expect(tiltTransform(false, -0.45, -0.45)).toBe('rotateX(1.125deg) rotateY(8.1deg)');
        });
});
