/**
 * TMDB serves the same picture at every size token, so the size in the URL is
 * the only thing deciding how many bytes a card costs.
 */
const TOKEN = /^https:\/\/image\.tmdb\.org\/t\/p\/(?:original|w\d+|h\d+)\//;

export function tmdb(url: string | null | undefined, size: string): string {
	if (!url) return '';
	return TOKEN.test(url) ? url.replace(TOKEN, `https://image.tmdb.org/t/p/${size}/`) : url;
}

/**
 * AniList keeps three renditions of every cover and they differ by a factor of
 * four in bytes (`medium` ~50 kB, `large` ~180 kB). A card is 130–220 px wide, so
 * letting the browser pick is worth more than any cache tuning: a phone grid was
 * pulling 2.7 MB of covers per view.
 */
export function coverSrcset(
	cover: { medium?: string; large?: string; extra_large?: string } | null | undefined
): string | undefined {
	if (!cover?.medium || !cover?.large) return undefined;
	const parts = [`${cover.medium} 230w`, `${cover.large} 460w`];
	if (cover.extra_large) parts.push(`${cover.extra_large} 600w`);
	return parts.join(', ');
}
