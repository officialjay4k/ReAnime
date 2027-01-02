import { untrack } from 'svelte';

/** Same-origin client for `/api/v1`, mirroring the site's fetch pattern. */
export interface ApiError {
	status: number;
	message: string;
}

/**
 * Reads that only an account can answer. A guest asking for one gets a 401 and a red
 * console line on every page that mounts a card, so the client refuses the call before
 * it leaves the browser. The shell binds the probe once the layout loader has said
 * whether there is a session, which for a guest is a known state.
 */
const SESSION_ONLY = [
	'/api/v1/watchlist',
	'/api/v1/notifications',
	'/api/v1/friends',
	'/api/v1/lists',
	'/api/v1/watch/continue',
	'/api/v1/quests',
	'/api/v1/xp'
];

let guestProbe: () => boolean = () => false;
let guestRecovery: (() => void) | null = null;

export function bindGuestProbe(fn: () => boolean) {
	guestProbe = fn;
}

/**
 * Called when the guest probe blocks a call. The probe is a cached answer, so it can
 * be wrong after a failed refresh or a network blip; letting the shell ask the server
 * again is what keeps a signed-in tab from staying signed out until a reload.
 */
export function bindGuestRecovery(fn: () => void) {
	guestRecovery = fn;
}

let recoveryAt = 0;
function askForRecovery() {
	if (!guestRecovery || Date.now() - recoveryAt < 3_000) return;
	recoveryAt = Date.now();
	guestRecovery();
}

const isSessionOnly = (path: string) =>
	SESSION_ONLY.some(
		(prefix) => path === prefix || path.startsWith(prefix + '?') || path.startsWith(prefix + '/')
	);

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
	// The probe reads session state, and a request made from an effect would otherwise make
	// that effect depend on it: `refresh()` writes the member back, the effect that asked
	// runs again, and the two spin. Reading the probe untracked keeps requests out of it.
	if (untrack(() => guestProbe() && isSessionOnly(path))) {
		askForRecovery();
		const err: ApiError = { status: 401, message: 'Sign in required' };
		throw err;
	}
	const res = await fetch(path, {
		credentials: 'same-origin',
		headers: {
			Accept: 'application/json',
			...(init.body ? { 'Content-Type': 'application/json' } : {}),
			...init.headers
		},
		...init
	});
	const text = await res.text();
	// A gateway error page is HTML, not JSON; letting JSON.parse throw here turned a
	// 502 into "signed out" for every caller that caught it.
	let data: any = null;
	try {
		data = text ? JSON.parse(text) : null;
	} catch {
		data = null;
	}
	if (!res.ok) {
		const err: ApiError = {
			status: res.status,
			message: (data && (data.message || data.error)) || `Request failed (${res.status})`
		};
		throw err;
	}
	return data as T;
}

export const get = <T>(path: string, init: RequestInit = {}) => api<T>(path, init);
export const post = async <T>(path: string, body?: unknown, init: RequestInit = {}) => {
	const out = await api<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}), ...init });
	if (path.startsWith('/api/v1/watchlist')) invalidateWatchlist();
	return out;
};
export const patch = <T>(path: string, body?: unknown) =>
	api<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) });
export const del = <T>(path: string) => api<T>(path, { method: 'DELETE' });

// AnimeCard and AnimeRating each fetched the whole watchlist on mount, so one
// home page made dozens of identical requests. A single in-flight promise and
// a 15-second result, keyed by user so an account switch never sees stale rows.
let watchlistCache: { key: string; at: number; data: Promise<unknown> } | null = null;
export function invalidateWatchlist() {
	watchlistCache = null;
}
export function getWatchlist<T>(userKey: string): Promise<T> {
	const now = Date.now();
	if (watchlistCache && watchlistCache.key === userKey && now - watchlistCache.at < 15_000) {
		return watchlistCache.data as Promise<T>;
	}
	const data = get<T>('/api/v1/watchlist');
	watchlistCache = { key: userKey, at: now, data };
	data.catch(() => {
		if (watchlistCache?.data === data) watchlistCache = null;
	});
	return data;
}

export interface AnimeCardData {
	anime_id: string;
	title: { english: string; native: string; romaji: string; user_preferred: string };
	cover_image: { color: string; extra_large: string; large: string; medium: string };
	banner_image: string;
	clearart?: string;
	description?: string;
	format: string;
	status: string;
	genres: string[];
	season: string;
	season_year: number;
	episodes: number;
	duration: string;
	subbed: number;
	dubbed: number;
	average_score: number;
	popularity: number;
	rating: string;
	trailer?: { id?: string; site?: string; thumbnail?: string } | null;
	can_watch: boolean;
	can_request: boolean;
	rank?: number;
}

// Both modes walk the same chain; JP only reorders it, so a title that ships
// without a romaji still renders instead of an empty label.
export const titleOf = (anime: AnimeCardData | null | undefined, romaji = false): string => {
	// A row can name a show this build does not carry, so the entry arrives with no
	// `anime` at all. Reading through it threw inside the list and unmounted the page.
	const t = anime?.title;
	const chain = romaji
		? [t?.romaji, t?.user_preferred, t?.english, t?.native]
		: [t?.english, t?.user_preferred, t?.romaji, t?.native];
	return chain.find((v) => typeof v === 'string' && v.trim()) ?? 'Untitled';
};

export const hrefFor = (anime: AnimeCardData) => `/anime/${anime.anime_id}`;
export const watchHrefFor = (anime: AnimeCardData) => `/watch/${anime.anime_id}`;
