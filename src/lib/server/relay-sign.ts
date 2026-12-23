import { signQuery } from './stream-token';

/**
 * Relay URLs carry an HMAC over `u|k|r`, and the key is per deployment. A resolved row is
 * pinned for a day, so a pin written by an isolate with a different key — a rotated secret,
 * a local run against the shared store — is a row whose signature no longer verifies. The
 * read path trusts it, the player gets 403, and the episode is dead until the pin expires.
 *
 * The signature is derived data: `u`, `k` and `r` are the durable part. Every row handed to
 * a browser is re-signed here, so a pin is key-agnostic and rotation costs nothing.
 */
const RELAY_PREFIXES = ['/api/v1/stream/', '/stream/'];

export function resignRelay(href: string): string {
	if (!href) return href;
	const at = href.indexOf('?');
	if (at < 0) return href;
	const path = href.slice(0, at);
	if (!RELAY_PREFIXES.some((prefix) => path.startsWith(prefix) || path.includes(prefix)))
		return href;
	const query = new URLSearchParams(href.slice(at + 1));
	const u = query.get('u');
	if (!u) return href;
	return `${path}?${signQuery(u, query.get('k') ?? '', query.get('r') ?? '')}`;
}

/** Re-sign the playable URL and every track of one row, leaving anything else untouched. */
export function resignRow<T>(row: T): T {
	if (!row || typeof row !== 'object') return row;
	const next = { ...(row as Record<string, unknown>) };
	if (typeof next.hls === 'string') next.hls = resignRelay(next.hls);
	if (typeof next.thumbnails === 'string') next.thumbnails = resignRelay(next.thumbnails);
	if (Array.isArray(next.subtitles))
		next.subtitles = next.subtitles.map((track) =>
			track && typeof (track as { url?: unknown }).url === 'string'
				? { ...(track as object), url: resignRelay((track as { url: string }).url) }
				: track
		);
	return next as T;
}

export const resignRows = <T>(rows: T[]): T[] => rows.map(resignRow);
