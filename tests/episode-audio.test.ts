import { describe, expect, it } from 'vitest';
import { audioMissing } from '../src/lib/utils/episode-audio';

describe('episode audio filter', () => {
        it('never hides anything under All', () => {
                expect(audioMissing('all', { sub: false, dub: false })).toBe(false);
        });

        it('hides the list only when the series lacks that audio', () => {
                expect(audioMissing('dub', { sub: true, dub: false })).toBe(true);
                expect(audioMissing('sub', { sub: false, dub: true })).toBe(true);
        });

        it('keeps every episode when the series has the audio somewhere', () => {
                expect(audioMissing('dub', { sub: true, dub: true })).toBe(false);
                expect(audioMissing('sub', { sub: true, dub: false })).toBe(false);
        });
});
