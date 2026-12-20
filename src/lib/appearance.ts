/**
 * Ported from v1's `src/lib/appearance.ts`. The glass level is a single number
 * (0-100, default 10) that drives four CSS variables; the stylesheet's own
 * defaults are the *maximum* look, and the stored level is what a visitor sees,
 * so without this the chrome renders far heavier than v1's.
 */
const GLASS_KEY = 'ch_glass_intensity';

export function getGlassIntensity(): number {
if (typeof localStorage === 'undefined') return 10;
const stored = localStorage.getItem(GLASS_KEY);
if (stored === null) return 10;
const n = parseInt(stored, 10);
return Number.isNaN(n) ? 10 : Math.max(0, Math.min(100, n));
}

export function applyGlass(val: number): void {
if (typeof document === 'undefined') return;
const level = Math.max(0, Math.min(100, val));
const blur = (level / 100) * 32;
const alpha = 0.02 + (level / 100) * 0.14;
const solidAlpha = 0.4 + (level / 100) * 0.55;
const border = 0.08 + (level / 100) * 0.12;
const root = document.documentElement.style;
root.setProperty('--glass-blur', `${blur.toFixed(1)}px`);
root.setProperty('--glass-alpha', alpha.toFixed(3));
root.setProperty('--glass-solid-alpha', solidAlpha.toFixed(3));
root.setProperty('--glass-border', border.toFixed(3));
}

export function setGlassIntensity(val: number): void {
const level = Math.max(0, Math.min(100, val));
try {
localStorage.setItem(GLASS_KEY, String(level));
} catch {
// A blocked store still applies the value for this session.
}
applyGlass(level);
}

/** Applies the stored level; safe to call on every boot. */
export function initAppearance(): void {
applyGlass(getGlassIntensity());
}
