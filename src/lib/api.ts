/** Same-origin client for `/api/v1`, mirroring the site's fetch pattern. */
export interface ApiError {
	status: number;
	message: string;
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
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
	const data = text ? JSON.parse(text) : null;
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
export const post = <T>(path: string, body?: unknown, init: RequestInit = {}) =>
	api<T>(path, { method: 'POST', body: JSON.stringify(body ?? {}), ...init });
export const patch = <T>(path: string, body?: unknown) =>
	api<T>(path, { method: 'PATCH', body: JSON.stringify(body ?? {}) });
export const del = <T>(path: string) => api<T>(path, { method: 'DELETE' });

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
	can_watch: boolean;
	can_request: boolean;
	rank?: number;
}

export const titleOf = (anime: AnimeCardData, romaji = false): string =>
	(romaji
		? anime.title.romaji
		: anime.title.english ||
			anime.title.romaji ||
			anime.title.native ||
			anime.title.user_preferred) || 'Untitled';

export const hrefFor = (anime: AnimeCardData) => `/anime/${anime.anime_id}`;
export const watchHrefFor = (anime: AnimeCardData) => `/watch/${anime.anime_id}`;
