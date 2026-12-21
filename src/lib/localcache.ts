/**
 * Small localStorage cache for read-only catalog calls.
 *
 * Everything here is best effort: a blocked or full store degrades to a plain
 * fetch, never an error, and only the browser side touches storage at all.
 */
import { browser } from '$app/environment';

const PREFIX = 'ra:c:';
const INDEX = `${PREFIX}index`;

interface Entry<T> {
	at: number;
	v: T;
}

function read<T>(key: string): Entry<T> | null {
	if (!browser) return null;
	try {
		const raw = localStorage.getItem(PREFIX + key);
		return raw ? (JSON.parse(raw) as Entry<T>) : null;
	} catch {
		return null;
	}
}

function write(key: string, value: unknown) {
	if (!browser) return;
	try {
		localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), v: value }));
		trackKey(key);
	} catch {
		// Out of quota or storage disabled.
	}
}

function trackKey(key: string) {
	const keys = read<string[]>(INDEX.replace(PREFIX, ''))?.v ?? [];
	if (keys.includes(key)) return;
	writeRaw(INDEX.replace(PREFIX, ''), [...keys, key].slice(-80));
}

function writeRaw(key: string, value: unknown) {
	try {
		localStorage.setItem(PREFIX + key, JSON.stringify({ at: Date.now(), v: value }));
	} catch {
		// ignore
	}
}

/** Drops cached entries whose key starts with `prefix` (e.g. after a write). */
export function invalidate(prefix: string) {
	if (!browser) return;
	const keys = read<string[]>('index')?.v ?? [];
	for (const key of keys) {
		if (key.startsWith(prefix)) {
			try {
				localStorage.removeItem(PREFIX + key);
			} catch {
				// ignore
			}
		}
	}
}

/**
 * Returns a cached body while it is younger than `maxAge`, otherwise fetches
 * through `fetcher` and stores the result.
 */
export async function cachedGet<T>(
	key: string,
	fetcher: () => Promise<T>,
	maxAge = 5 * 60_000
): Promise<T> {
	const hit = read<T>(key);
	if (hit && Date.now() - hit.at < maxAge) return hit.v;
	const value = await fetcher();
	// An empty list is how a cold or failing upstream answers, and caching it pins
	// the blank panel for the whole TTL even once the upstream recovers.
	const empty =
		Array.isArray((value as { results?: unknown })?.results) &&
		(value as { results: unknown[] }).results.length === 0;
	if (!empty) write(key, value);
	return value;
}
