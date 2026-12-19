/**
 * TMDB serves the same picture at every size token, so the size in the URL is
 * the only thing deciding how many bytes a card costs.
 */
const TOKEN = /^https:\/\/image\.tmdb\.org\/t\/p\/(?:original|w\d+|h\d+)\//;

export function tmdb(url: string | null | undefined, size: string): string {
	if (!url) return '';
	return TOKEN.test(url) ? url.replace(TOKEN, `https://image.tmdb.org/t/p/${size}/`) : url;
}
