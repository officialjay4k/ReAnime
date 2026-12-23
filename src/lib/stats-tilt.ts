/** The reference's card leans toward the pointer: 18deg across the half-width and
 *  2.5deg across the half-height, measured off its own matrix at the four corners
 *  (rotateY +-8.10, rotateX +-1.14 at a 45% offset). */
export const TILT_Y_DEG = 18;
export const TILT_X_DEG = 2.5;

export function tiltAngles(dx: number, dy: number): { x: number; y: number } {
        return { x: -dy * TILT_X_DEG, y: -dx * TILT_Y_DEG };
}

export function tiltTransform(flipped: boolean, dx: number, dy: number): string {
        const { x, y } = tiltAngles(dx, dy);
        return `rotateX(${x}deg) rotateY(${(flipped ? 180 : 0) + y}deg)`;
}
