import { describe, expect, it } from 'vitest';
import { titleOf } from '../src/lib/api';

describe('titleOf', () => {
it('labels an entry whose catalogue lookup missed instead of throwing', () => {
expect(titleOf(undefined)).toBe('Untitled');
expect(titleOf(null)).toBe('Untitled');
});

it('walks the chain past a missing field', () => {
const card = { title: { romaji: 'Sousou no Frieren' } } as never;
expect(titleOf(card)).toBe('Sousou no Frieren');
expect(titleOf(card, true)).toBe('Sousou no Frieren');
});

it('prefers english unless the romaji order is asked for', () => {
const card = { title: { english: 'Frieren', romaji: 'Sousou no Frieren' } } as never;
expect(titleOf(card)).toBe('Frieren');
expect(titleOf(card, true)).toBe('Sousou no Frieren');
});
});
