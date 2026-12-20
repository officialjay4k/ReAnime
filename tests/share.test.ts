import { describe, expect, it } from 'vitest';
import { shareDescription, shareImageUrl } from '../src/lib/share';

/**
 * A link card fails in two specific ways: the crawler cannot fetch a data: URI,
 * and a description with markdown removed naively reads "description ." Both are
 * pinned here.
 */
describe('share image', () => {
	it('keeps a real remote image', () => {
		expect(shareImageUrl('https://cdn.example/pic.webp')).toBe('https://cdn.example/pic.webp');
	});

	it('makes a site-relative image absolute', () => {
		expect(shareImageUrl('/cosmetics/aurora_ice_fox.avif')).toBe(
			'https://ch.4kun.top/cosmetics/aurora_ice_fox.avif'
		);
	});

	it('replaces an inline placeholder with the site card', () => {
		expect(shareImageUrl('data:image/svg+xml,%3Csvg%3E')).toBe(
			'https://ch.4kun.top/og-community.jpg'
		);
	});

	it('falls back when there is no image at all', () => {
		expect(shareImageUrl(null)).toBe('https://ch.4kun.top/og-community.jpg');
		expect(shareImageUrl('')).toBe('https://ch.4kun.top/og-community.jpg');
	});
});

describe('share description', () => {
	it('strips markdown without leaving a space before punctuation', () => {
		expect(shareDescription('Checking that a shared link carries a **description**.')).toBe(
			'Checking that a shared link carries a description.'
		);
	});

	it('flattens headings, emphasis and links to words', () => {
		expect(shareDescription('## Title\n\nsome **bold** and _italic_ and [a link](https://x.test)')).toBe(
			'Title some bold and italic and a link https://x.test'
		);
	});

	it('cuts to the length a card shows', () => {
		const long = shareDescription('word '.repeat(100));
		expect(long.length).toBeLessThanOrEqual(160);
		expect(long.endsWith(' ')).toBe(false);
	});

	it('handles an empty body', () => {
		expect(shareDescription(undefined)).toBe('');
	});
});
