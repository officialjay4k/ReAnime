/**
 * Every time a person reads is Eastern, 12-hour, with the zone spelled out.
 * Internal timestamps stay UTC; only the rendering changes here.
 */
const ZONE = 'America/New_York';

export type Stamp = string | number | Date | null | undefined;

function parts(stamp: Stamp, options: Intl.DateTimeFormatOptions): string {
	if (stamp === null || stamp === undefined || stamp === '') return '';
	const date = stamp instanceof Date ? stamp : new Date(stamp);
	if (Number.isNaN(date.getTime())) return '';
	return new Intl.DateTimeFormat('en-US', {
		timeZone: ZONE,
		hour12: true,
		...options
	}).format(date);
}

/** "5:41 PM EST" — a clock time with its zone. */
export const etClock = (stamp: Stamp): string =>
	parts(stamp, { hour: 'numeric', minute: '2-digit', timeZoneName: 'short' });

/** "5:41 PM" — a clock time where the zone is already stated nearby. */
export const etHour = (stamp: Stamp): string =>
	parts(stamp, { hour: 'numeric', minute: '2-digit' });

/** "Dec 19" */
export const etDay = (stamp: Stamp): string => parts(stamp, { month: 'short', day: 'numeric' });

/** "Fri, Dec 19" */
export const etWeekday = (stamp: Stamp): string =>
	parts(stamp, { weekday: 'short', month: 'short', day: 'numeric' });

/** "December 19, 2025" */
export const etDate = (stamp: Stamp): string =>
	parts(stamp, { month: 'long', day: 'numeric', year: 'numeric' });

/** "Dec 19, 2025" */
export const etDateShort = (stamp: Stamp): string =>
	parts(stamp, { month: 'short', day: 'numeric', year: 'numeric' });

/** "EST" in winter, "EDT" in summer. */
export function etZone(at: Stamp = new Date()): string {
	const name = parts(at, { timeZoneName: 'short' }).split(', ').pop() ?? '';
	return /^E[DS]T$/.test(name) ? name : 'ET';
}

/** A calendar day in Eastern terms, for grouping "today" against stored dates. */
export function etDayKey(stamp: Stamp): string {
	if (stamp === null || stamp === undefined || stamp === '') return '';
	const date = stamp instanceof Date ? stamp : new Date(stamp);
	if (Number.isNaN(date.getTime())) return '';
	return new Intl.DateTimeFormat('en-CA', {
		timeZone: ZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).format(date);
}

/**
 * The reference renders schedule times in the viewer's own zone: the server writes
 * the stored wall clock, the browser rewrites it after hydration. These two helpers
 * are that pair, so markup never disagrees with itself mid-hydration.
 */
export const utcHour = (stamp: Stamp): string =>
        parts(stamp, { hour: 'numeric', minute: '2-digit', timeZone: 'UTC' });

export const localHour = (stamp: Stamp): string => {
        if (stamp === null || stamp === undefined || stamp === '') return '';
        const date = stamp instanceof Date ? stamp : new Date(stamp);
        if (Number.isNaN(date.getTime())) return '';
        return new Intl.DateTimeFormat('en-US', { hour: 'numeric', minute: '2-digit', hour12: true }).format(date);
};

/**
 * The viewer's own calendar day. Schedule grouping follows this, not the stored
 * UTC date, so a 02:00Z release belongs to the previous evening in New York.
 */
export const localDayKey = (stamp: Stamp): string => {
        if (stamp === null || stamp === undefined || stamp === '') return '';
        const date = stamp instanceof Date ? stamp : new Date(stamp);
        if (Number.isNaN(date.getTime())) return '';
        return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
};
