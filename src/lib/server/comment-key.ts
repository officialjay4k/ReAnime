/**
 * Comments are stored under a key that the list endpoint can rebuild from the URL.
 * An episode list asks for `slug:episode`; anything else asks for its own id. A
 * write that keeps only the slug is invisible to the episode list, which is how a
 * comment can post successfully and be gone on the next load.
 */
export function commentTargetId(
	targetType: string,
	targetId: string,
	episode: string | number | null | undefined
): string {
	const id = String(targetId ?? '');
	const ep = episode === null || episode === undefined ? '' : String(episode);
	if (targetType !== 'episode' || !ep || id.includes(':')) return id;
	return `${id}:${ep}`;
}

/** The show a comment key belongs to, for watchlist notifications. */
export function animeOfTarget(targetId: string): string {
	return String(targetId ?? '').split(':')[0];
}
