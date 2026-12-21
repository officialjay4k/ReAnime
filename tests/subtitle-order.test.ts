import { describe, expect, it } from 'vitest';
import { toV1Subtitles } from '../src/lib/player-v1/adapt';

describe('toV1Subtitles', () => {
        it('puts English first so the player opens on an English track', () => {
                const out = toV1Subtitles([
                        { url: '/ar.ass', label: 'Arabic (Arabic)', lang: 'ar' },
                        { url: '/en.ass', label: 'English (English)', lang: 'en' },
                        { url: '/es.ass', label: 'Spanish (Spanish (LA))', lang: 'es' }
                ]);
                expect(out.map((track) => track.lang)).toEqual(['en', 'ar', 'es']);
        });

        it('keeps the provider order within a language and pushes Japanese last', () => {
                const out = toV1Subtitles([
                        { url: '/ja.ass', label: 'Japanese', lang: 'ja' },
                        { url: '/en-b.ass', label: 'English (Dubtitle)', lang: 'en' },
                        { url: '/en-a.ass', label: 'English (Formatted)', lang: 'en' },
                        { url: '/pt.ass', label: 'Portuguese', lang: 'pt' }
                ]);
                expect(out.map((track) => track.label)).toEqual([
                        'English (Dubtitle)',
                        'English (Formatted)',
                        'Portuguese',
                        'Japanese'
                ]);
        });

        it('drops tracks with no url', () => {
                expect(toV1Subtitles([{ label: 'English', lang: 'en' }])).toEqual([]);
        });
});
