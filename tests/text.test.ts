import { describe, it, expect } from 'vitest';
import { aboutHtml, cleanText, plainText, truncate } from '../src/lib/utils/text';

describe('description cleaning', () => {
        it('turns br pairs into a single paragraph break', () => {
                const raw = 'First line.<br><br>\r\nSecond paragraph.';
                expect(cleanText(raw)).toBe('First line.\n\nSecond paragraph.');
        });

        it('drops inline tags but keeps their text', () => {
                expect(cleanText('A <i>very</i> good <b>show</b>')).toBe('A very good show');
        });

        it('decodes the entities AniList emits', () => {
                expect(cleanText('Tom &amp; Jerry&#039;s &quot;show&quot;')).toBe('Tom & Jerry\'s "show"');
        });

        it('collapses runs of blank lines and trims', () => {
                expect(cleanText('\n\n  a<br><br><br>b  \n\n')).toBe('a\n\nb');
        });

        it('handles null and non-string input', () => {
                expect(cleanText(null)).toBe('');
                expect(cleanText(undefined)).toBe('');
                expect(cleanText(42)).toBe('42');
        });

        it('plainText flattens to a single line for teasers', () => {
                expect(plainText('a<br><br>b\r\nc')).toBe('a b c');
        });

        it('truncate cuts on a word boundary and marks the cut', () => {
                expect(truncate('the quick brown fox', 12)).toBe('the quick…');
                expect(truncate('short', 20)).toBe('short');
        });
});

describe('aboutHtml', () => {
        it('keeps the emphasis and breaks the card draws', () => {
                expect(aboutHtml('One Piece<br><b>Bold</b> and <i>italic</i>')).toBe(
                        'One Piece<br><b>Bold</b> and <i>italic</i>'
                );
        });

        it('drops every tag it does not draw, attributes and all', () => {
                expect(aboutHtml('<a href="https://x.test" onclick="evil()">link</a><script>bad()</script>')).toBe('linkbad()');
        });

        it('cannot smuggle a handler through a kept tag', () => {
                expect(aboutHtml('<b onmouseover="evil()">bold</b>')).toBe('<b>bold</b>');
        });

        it('escapes a bare angle bracket instead of eating the rest', () => {
                expect(aboutHtml('1 < 2 and 3 > 2')).toBe('1 &lt; 2 and 3 &gt; 2');
        });
});
