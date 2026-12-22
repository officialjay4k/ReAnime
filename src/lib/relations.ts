/**
 * Kicker labels on the related rail. The reference builds the base name from the
 * shortest TV title in the set and then strips it out of each sibling's title, so
 * "Attack on Titan Season 3" in a set whose base is "Attack on Titan" reads
 * "SEASON 3". The rest of the ladder is copied from the reference verbatim.
 */

const ROMAN: Record<string, number> = {
	II: 2,
	III: 3,
	IV: 4,
	V: 5,
	VI: 6,
	VII: 7,
	VIII: 8,
	IX: 9,
	X: 10
};

const formatFallback = (format: string) => {
	if (format === 'MOVIE') return 'MOVIE';
	if (format === 'SPECIAL') return 'SPECIAL';
	if (format === 'OVA' || format === 'OAD') return format;
	if (format === 'ONA') return 'ONA';
	return 'SEASON 1';
};

export function relationLabel(title: string, baseTitle = '', format = 'TV'): string {
	let rest = String(title ?? '');

	const seasonWithPart = rest.match(/Season\s+(\d+)(?:\s*[,-]?\s*Part\s*(\d+))?/i);
	if (seasonWithPart) {
		return seasonWithPart[2]
			? `SEASON ${seasonWithPart[1]}, PART ${seasonWithPart[2]}`
			: `SEASON ${seasonWithPart[1]}`;
	}
	const ordinalSeason = rest.match(/(\d+)(?:st|nd|rd|th)\s+Season/i);
	if (ordinalSeason) return `SEASON ${ordinalSeason[1]}`;
	const part = rest.match(/\bPart\s*(\d+)\b/i);
	if (part) return `PART ${part[1]}`;

	const lower = rest.toLowerCase();
	const base = String(baseTitle ?? '').toLowerCase();
	if (base && lower.includes(base)) {
		const at = lower.indexOf(base);
		rest = rest.substring(0, at) + rest.substring(at + base.length);
	}

	rest = rest.replace(/^[:\-\s–—]+|[:\-\s–—]+$/g, '').trim();
	if (format === 'MOVIE') rest = rest.replace(/^(the\s+)?movie\s*[:\-\s–—]*/i, '').trim();

	if (!rest) return formatFallback(format);
	if (/^\d+$/.test(rest)) return `SEASON ${rest}`;

	const roman = ROMAN[rest.toUpperCase()];
	if (roman) return `SEASON ${roman}`;

	if (rest.length > 25) {
		if (format === 'MOVIE') return 'MOVIE';
		if (format === 'SPECIAL') return 'SPECIAL';
		if (format === 'OVA' || format === 'OAD') return format;
		if (format === 'ONA') return 'ONA';
		return 'SERIES';
	}

	const upper = rest.toUpperCase();
	if (format === 'MOVIE' && !upper.startsWith('MOVIE')) return `MOVIE: ${upper}`;
	if (format === 'SPECIAL' && !upper.startsWith('SPECIAL')) return `SPECIAL: ${upper}`;
	if (
		(format === 'OVA' || format === 'OAD') &&
		!upper.startsWith('OVA') &&
		!upper.startsWith('OAD')
	) {
		return `${format}: ${upper}`;
	}
	return upper;
}

/** Shortest TV title in the set is the base the rest are measured against. */
export function relationBaseTitle(titles: string[], fallback = ''): string {
	const clean = (t: unknown) => String(t ?? '').trim();
	const tv = titles.filter((t) => clean(t)).map(clean);
	return [...tv].sort((a, b) => a.length - b.length)[0] || clean(fallback);
}
