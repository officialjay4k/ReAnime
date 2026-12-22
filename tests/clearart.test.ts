import { describe, expect, it } from 'vitest';
import { clearartFor } from '../src/lib/hero-art';

describe('clearartFor', () => {
it('matches an exact title', () => {
expect(clearartFor(['Nia Liston'])).toContain('png');
});

it('matches when a subtitle follows the name', () => {
expect(clearartFor(['Nia Liston: The Merciless Witch'])).toContain('rOqrplgINFfugqgXzsTmXzP0Pye.png');
});

it('finds a logo for a capitalised name', () => {
expect(clearartFor(['The Apothecary Diaries Season 3'])).toContain('6JpmIe9cJcbG6hecyN6ml8AG6RC.png');
});

it('returns nothing rather than borrowing an unrelated logo', () => {
expect(clearartFor(['Some Title Nobody Filed'])).toBeNull();
});
});
