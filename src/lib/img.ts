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
/**
 * The catalogue stores whatever rendition the source handed us, and for AniList
 * titles that is the `medium` path in all three slots — a 230 px file behind a
 * 200 px card at 2x, which is exactly the blur the owner sees. AniList serves the
 * same hash under `/cover/large/`, so the path is the only thing to change.
 */
const ANILIST_COVER = /\/cover\/(?:small|medium|large)\//;

export function hires(url: string | null | undefined): string {
	if (!url) return '';
	return ANILIST_COVER.test(url) ? url.replace(ANILIST_COVER, '/cover/large/') : url;
}

export function coverSrcset(
	cover: { medium?: string; large?: string; extra_large?: string } | null | undefined
): string | undefined {
	if (!cover?.large) return undefined;
	// Only sharp renditions go in: a 230 px candidate loses to nothing but the
	// browser's own density guess, and on a 2x card that guess is the blur.
	const sharp = hires(cover.extra_large || cover.large);
	const parts = [`${sharp} 600w`];
	if (cover.medium && cover.medium !== cover.large) {
		const mid = hires(cover.large);
		if (mid !== sharp) parts.push(`${mid} 460w`);
	}
	return parts.join(', ');
}

/**
 * AniList 404s the `large` rendition of a few covers and keeps only `medium`,
 * and on a server-rendered page the error fires before hydration, so an
 * `onerror` handler never sees it. This action checks the element once and then
 * watches it: fall back to the rendition the catalogue actually has, and only
 * hide the picture when that fails too.
 */
export function posterFallback(node: HTMLImageElement, medium: string | undefined) {
	const hide = () => {
		// Keep the card painted instead of leaving an invisible hole; the broken
		// rendition is still preferable to a card that looks unrendered.
		node.style.opacity = '1';
	};
	const onError = () => {
		node.removeEventListener('error', onError);
		if (medium && node.src !== medium) {
			node.removeAttribute('srcset');
			node.addEventListener('error', hide, { once: true });
			node.src = medium;
			return;
		}
		hide();
	};
	if (node.complete && node.naturalWidth === 0) onError();
	else node.addEventListener('error', onError);
	return {
		destroy() {
			node.removeEventListener('error', onError);
			node.removeEventListener('error', hide);
		}
	};
}
