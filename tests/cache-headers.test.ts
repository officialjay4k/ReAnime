import { describe, expect, it } from 'vitest';
import { applyDocumentCacheHeaders, isDocument } from '../src/lib/server/cache-headers';

const html = () =>
	new Response('<!doctype html><html></html>', {
		status: 200,
		headers: { 'content-type': 'text/html; charset=utf-8' }
	});

const request = (accept: string, method = 'GET') =>
	new Request('https://ch.4kun.top/home', { method, headers: { accept } });

describe('document cache policy', () => {
	it('treats an accept: text/html request as a document', () => {
		expect(isDocument(request('text/html,application/xhtml+xml'), html())).toBe(true);
	});

	it('treats an HTML response as a document even without the accept header', () => {
		expect(isDocument(request('*/*'), html())).toBe(true);
	});

	it('leaves JSON and asset responses alone', () => {
		const json = new Response('{}', { headers: { 'content-type': 'application/json' } });
		const asset = new Response('js', {
			headers: { 'content-type': 'text/javascript', 'cache-control': 'public, max-age=31536000, immutable' }
		});
		expect(isDocument(request('application/json'), json)).toBe(false);
		expect(isDocument(request('*/*'), asset)).toBe(false);
		expect(asset.headers.get('cache-control')).toBe('public, max-age=31536000, immutable');
	});

	it('ignores non-GET methods', () => {
		const post = new Request('https://ch.4kun.top/api/v1/comments', { method: 'POST' });
		expect(isDocument(post, html())).toBe(false);
	});

	it('marks a document as revalidate-always and never edge-storable', () => {
		const res = applyDocumentCacheHeaders(html());
		expect(res.headers.get('cache-control')).toBe('no-cache, must-revalidate');
		expect(res.headers.get('cdn-cache-control')).toBe('no-store');
		expect(res.headers.get('cloudflare-cdn-cache-control')).toBe('no-store');
	});

	it('never leaves a positive max-age on a document', () => {
		// The regression: `public, max-age=14400` came from an s-maxage the edge
		// rewrote, and a four-hour-old shell loads chunks that no longer exist.
		const res = applyDocumentCacheHeaders(
			new Response('<!doctype html>', {
				headers: { 'content-type': 'text/html', 'cache-control': 'public, max-age=14400' }
			})
		);
		expect(res.headers.get('cache-control')).not.toMatch(/max-age=[1-9]/);
		expect(res.headers.get('cache-control')).toContain('no-cache');
	});

it('stays out of the adapter\'s Workers cache', () => {
// adapter-cloudflare stores a response in caches.default unless its
// cache-control mentions private/no-cache/no-store, so `public,
// s-maxage=60` used to pin a document in the colo for a minute plus five
// of stale-while-revalidate. Mirror that predicate here.
const cacheable = (value: string) => !/(private|no-cache|no-store)/i.test(value);
const res = applyDocumentCacheHeaders(html());
expect(cacheable(res.headers.get('cache-control') ?? '')).toBe(false);
expect(cacheable('public, max-age=0, s-maxage=60, stale-while-revalidate=300')).toBe(true);
});

	it('covers error documents too', () => {
		const notFound = new Response('<!doctype html><h1>Not found</h1>', {
			status: 404,
			headers: { 'content-type': 'text/html' }
		});
		expect(isDocument(request('text/html'), notFound)).toBe(true);
		applyDocumentCacheHeaders(notFound);
		expect(notFound.headers.get('cache-control')).toBe('no-cache, must-revalidate');
	});
});
