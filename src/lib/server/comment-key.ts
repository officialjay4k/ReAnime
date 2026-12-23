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

/**
 * The catalogue id a stored key belongs to, when the key names a show.
 *
 * Upstream ids carry a base36 suffix (`made-in-abyss-mhbr7c`), and a comment
 * written before a catalogue refresh can keep an older one (`...mhbr7c8`).
 * The link a leaderboard row prints has to open the page that exists, so the
 * resolver tries the catalogue's own matcher and then the neighbouring suffix
 * lengths before giving up.
 */
export function resolveKey<T>(
	targetId: string,
	lookup: (id: string) => T | undefined
): T | undefined {
	const raw = animeOfTarget(targetId);
	if (!raw) return undefined;
	const direct = lookup(raw);
	if (direct) return direct;
	// The suffix drifted by a character or three: the stem is unchanged.
	for (const drop of [1, 2, 3]) {
		const trimmed = raw.slice(0, raw.length - drop);
		if (!trimmed || trimmed.endsWith('-')) continue;
		const hit = lookup(trimmed);
		if (hit) return hit;
		const withStem = `${trimmed}-`;
		if (!raw.startsWith(withStem)) continue;
	}
	// A key that carried the wrong stem entirely still names one show by title.
	return lookup(raw.replace(/-[a-z0-9]{5,8}$/i, ''));
}
