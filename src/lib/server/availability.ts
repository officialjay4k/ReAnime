/**
 * The live site exposes one exclusive state per title, and the preview page's
 * call-to-action follows it directly: a playable episode means Watch Now, a
 * released title without one can be requested, and an unreleased title shows a
 * disabled "Upcoming" button and never enters the request pool.
 */
export interface Availability {
	canWatch: boolean;
	canRequest: boolean;
	upcoming: boolean;
}

const UNRELEASED = new Set([
	'NOT YET RELEASED',
	'NOT_YET_RELEASED',
	'NOT YET AIRED',
	'NOT_YET_AIRED',
	'UNANNOUNCED'
]);

export const isUnreleased = (status?: string | null): boolean =>
	UNRELEASED.has(
		String(status ?? '')
			.trim()
			.toUpperCase()
			.replace(/\s+/g, '_')
	);

export function availability(row: {
	status?: string | null;
	subbed?: number | null;
	dubbed?: number | null;
}): Availability {
	const playable = (row.subbed ?? 0) + (row.dubbed ?? 0) > 0;
	const upcoming = isUnreleased(row.status);
	return {
		canWatch: playable,
		canRequest: !playable && !upcoming,
		upcoming
	};
}
