import { describe, expect, it } from 'vitest';
import { aliasTarget } from '../src/lib/server/aliases';

describe('path aliases', () => {
	it('sends the old settings page to the preferences panel', () => {
		expect(aliasTarget('/settings')).toBe('/profile/preferences');
		expect(aliasTarget('/user/settings')).toBe('/profile/preferences');
	});

	it('tolerates a trailing slash and leaves real paths alone', () => {
		expect(aliasTarget('/settings/')).toBe('/profile/preferences');
		expect(aliasTarget('/watchlist')).toBeNull();
		expect(aliasTarget('/')).toBeNull();
		expect(aliasTarget('/anime/naruto-bjfend')).toBeNull();
	});

	it('keeps the query the visitor brought', () => {
		expect(aliasTarget('/browse', '?q=naruto')).toBe('/search?q=naruto');
	});

	it('applies the alias query when the visitor brought none', () => {
		expect(aliasTarget('/ongoing')).toBe('/search?status=RELEASING');
		expect(aliasTarget('/movies', '?year=2024')).toBe('/search?year=2024');
	});

	it('never redirects to a page that answers 404', () => {
// /parties is deliberately absent (upstream has no such surface), so an alias
// pointing there would turn a dead link into a slower dead link.
expect(aliasTarget('/party')).toBeNull();
expect(aliasTarget('/rooms')).toBeNull();
});

it('does not shadow a deeper path that starts with an alias', () => {
		expect(aliasTarget('/anime/one-piece-xamk74')).toBeNull();
	});
});
