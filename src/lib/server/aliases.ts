/**
 * The site this rebuild replaces has pages at paths this build does not use, and
 * people arrive from bookmarks, Discord messages and search results. Each alias
 * answers with a permanent redirect so the link keeps working and the old URL is
 * replaced in the browser.
 */
const PATH_ALIASES: Record<string, string> = {
	'/settings': '/profile/preferences',
	'/profile/settings': '/profile/preferences',
	'/user/settings': '/profile/preferences',
	'/preferences': '/profile/preferences',
	'/account': '/profile',
	'/account/settings': '/profile/preferences',
	'/random-anime': '/random',
	'/w2g': '/watch2gether',
	'/watch-together': '/watch2gether',
	'/messages': '/profile/messages',
	'/notif': '/notifications',
	'/alerts': '/notifications',
	'/anime': '/search',
	'/browse': '/search',
	'/ongoing': '/search?status=RELEASING',
	'/movies': '/search?format=MOVIE',
	'/forum': '/community'
};

/** The path an alias points at, or null when the path is not an alias. */
export function aliasTarget(pathname: string, search = ''): string | null {
	const key = pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
	const target = PATH_ALIASES[key];
	if (!target) return null;
	// A query the visitor brought along wins over the one baked into the alias.
	const query =
		search && search !== '?'
			? search
			: target.includes('?')
				? target.slice(target.indexOf('?'))
				: '';
	const path = target.split('?')[0];
	return query ? `${path}${query.startsWith('?') ? query : `?${query}`}` : path;
}
