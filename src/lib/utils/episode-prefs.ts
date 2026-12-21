const YEAR = 315360000;

const read = (name: string): string | null => {
	if (typeof document === 'undefined') return null;
	const m = document.cookie.match(new RegExp(`(?:^|;\\s*)${name}=([^;]*)`));
	return m ? decodeURIComponent(m[1]) : null;
};

const write = (name: string, value: string) => {
	if (typeof document === 'undefined') return;
	document.cookie = `${name}=${encodeURIComponent(value)}; path=/; max-age=${YEAR}; SameSite=Lax`;
};

/** Episode panel preferences live in cookies, the way the reference keeps them. */
export const readEpisodePref = (name: 'episodeView' | 'spoilerMode'): string | null => read(name);

export const writeEpisodePref = (name: 'episodeView' | 'spoilerMode', value: string): void =>
	write(name, value);

/** The audio filter is remembered per title rather than per browser. */
export const audioFilterKey = (animeId: string): string => `project_r_ep_lang_filter:${animeId}`;
