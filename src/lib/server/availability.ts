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

export interface AirDate {
	year?: number | null;
	month?: number | null;
	day?: number | null;
}

/** A title stops being "upcoming" the moment its air date passes, even if the
 * catalogue still carries the pre-release status. */
const hasAired = (start?: AirDate | null): boolean => {
	if (!start?.year) return false;
	const stamp = Date.UTC(start.year, (start.month ?? 1) - 1, start.day ?? 1);
	return stamp <= Date.now();
};

export function availability(row: {
	status?: string | null;
	subbed?: number | null;
	dubbed?: number | null;
	start_date?: AirDate | null;
}): Availability {
	const playable = (row.subbed ?? 0) + (row.dubbed ?? 0) > 0;
	const upcoming = isUnreleased(row.status) && !hasAired(row.start_date);
	return {
		canWatch: playable,
		canRequest: !playable && !upcoming,
		upcoming
	};
}
