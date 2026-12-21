import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const css = readFileSync(new URL('../src/lib/styles/radius.css', import.meta.url), 'utf8').replace(/\s+/g, ' ');

/** The reference derives every radius from --radius .45rem, measured on the live site. */
describe('radius ladder', () => {
it('keeps the reference base and steps', () => {
expect(css).toContain('--radius: 0.45rem');
expect(css).toContain('--radius-lg: var(--radius)');
expect(css).toContain('--radius-xl: calc(var(--radius) * 1.4)');
expect(css).toContain('--radius-2xl: calc(var(--radius) * 1.8)');
expect(css).toContain('--radius-3xl: calc(var(--radius) * 2.2)');
});
});
