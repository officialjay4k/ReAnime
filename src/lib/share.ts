/**
 * What a shared link looks like when someone pastes it into Discord, Slack or X.
 * Both rules exist because of a way a card breaks: a crawler cannot fetch a data:
 * URI, and markdown stripped naively leaves a space before the full stop.
 */
const DEFAULT_ORIGIN = 'https://ch.4kun.top';
const FALLBACK_IMAGE = '/og-community.jpg';

/** An absolute http(s) image the crawler can fetch, or the site card. */
export function shareImageUrl(
	raw: string | null | undefined,
	origin: string = DEFAULT_ORIGIN,
	fallback: string = FALLBACK_IMAGE
): string {
	const value = String(raw ?? '').trim();
	if (/^https:\/\//i.test(value)) return value;
	if (value.startsWith('/')) return `${origin}${value}`;
	return `${origin}${fallback}`;
}

/** The opening words of a post, with markdown taken out and no space left before punctuation. */
export function shareDescription(markdown: string | null | undefined, max = 160): string {
	return String(markdown ?? '')
		.replace(/[#>*_`~[\]()!-]/g, ' ')
		.replace(/\s+/g, ' ')
		.replace(/\s+([.,!?;:])/g, '$1')
		.trim()
		.slice(0, max)
		.trim();
}
