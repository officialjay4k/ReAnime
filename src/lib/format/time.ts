/**
 * Every clock time the interface shows is Eastern, 12-hour, with the zone name.
 * Storage and transport stay UTC; only the presentation layer converts.
 */
export const ET_ZONE = 'America/New_York';

const format = (date: Date, options: Intl.DateTimeFormatOptions): string =>
	new Intl.DateTimeFormat('en-US', {
		timeZone: ET_ZONE,
		hour12: true,
		...options
	}).format(date);

const toDate = (value: Date | string | number): Date =>
	value instanceof Date ? value : new Date(value);

export const etZone = (value: Date | string | number = new Date()): string => {
	const name = new Intl.DateTimeFormat('en-US', { timeZone: ET_ZONE, timeZoneName: 'short' })
		.formatToParts(toDate(value))
		.find((part) => part.type === 'timeZoneName')?.value;
	return name === 'EDT' || name === 'EST' ? name : 'ET';
};

/** `5:41 PM` — the clock alone, for lists that already name the day. */
export const etClock = (value: Date | string | number): string =>
	format(toDate(value), { hour: 'numeric', minute: '2-digit' });

/** `5:41 PM EST` — the clock with its zone, for anything time-of-day precise. */
export const etTime = (value: Date | string | number): string => {
	const date = toDate(value);
	return `${etClock(date)} ${etZone(date)}`;
};

/** `Dec 18, 2026` */
export const etDate = (value: Date | string | number): string =>
	format(toDate(value), { month: 'short', day: 'numeric', year: 'numeric' });

/** `Dec 18, 2026, 5:41 PM EST` */
export const etDateTime = (value: Date | string | number): string => {
	const date = toDate(value);
	return `${etDate(date)}, ${etTime(date)}`;
};

/** `2026/12/18 5:41:00 PM EST` — the "as of" stamp under live widgets. */
export const etStamp = (value: Date | string | number = new Date()): string => {
	const date = toDate(value);
	const day = format(date, { year: 'numeric', month: '2-digit', day: '2-digit' }).replace(
		/(\d+)\/(\d+)\/(\d+)/,
		'$3/$1/$2'
	);
	const clock = format(date, { hour: 'numeric', minute: '2-digit', second: '2-digit' });
	return `${day} ${clock} ${etZone(date)}`;
};

/** `Friday, December 18` — schedule day headings. */
export const etWeekday = (value: Date | string | number): string =>
	format(toDate(value), { weekday: 'long', month: 'long', day: 'numeric' });

const WEEKDAY_ORDER = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Monday-first index of the Eastern calendar day. */
export const etDayIndex = (value: Date | string | number = new Date()): number => {
	const name = format(toDate(value), { weekday: 'short' });
	return WEEKDAY_ORDER.indexOf(name);
};

const etDayParts = (value: Date | string | number) => {
	const parts = new Intl.DateTimeFormat('en-US', {
		timeZone: ET_ZONE,
		year: 'numeric',
		month: '2-digit',
		day: '2-digit'
	}).formatToParts(toDate(value));
	const read = (type: string) => Number(parts.find((part) => part.type === type)?.value);
	return { year: read('year'), month: read('month'), day: read('day') };
};

/** Day of the month in Eastern time, optionally shifted by whole days. */
export const etDayOfMonth = (value: Date | string | number = new Date(), offset = 0): number => {
	const { year, month, day } = etDayParts(value);
	return new Date(Date.UTC(year, month - 1, day + offset)).getUTCDate();
};

/** `2026-12-18` in Eastern time, for day buckets that follow the viewer's clock. */
export const etDayKey = (value: Date | string | number = new Date()): string => {
	const { year, month, day } = etDayParts(value);
	return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
};

/** `Thu, Dec 18` for a `YYYY-MM-DD` day bucket; noon UTC keeps the calendar day stable. */
export const etDayLabel = (day: string): string =>
	format(new Date(`${day}T12:00:00Z`), { weekday: 'short', month: 'short', day: 'numeric' });

/** `December 18, 2026` — long form for profile and settings metadata. */
export const etLongDate = (value: Date | string | number): string =>
	format(toDate(value), { month: 'long', day: 'numeric', year: 'numeric' });

/** `Dec 2026` — month buckets such as "joined". */
export const etMonthYear = (value: Date | string | number): string =>
	format(toDate(value), { month: 'short', year: 'numeric' });
