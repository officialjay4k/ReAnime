/**
 * Cache policy for HTML documents.
 *
 * A document is a pointer to a build, not content: it names chunk files that are
 * replaced on every deploy. Storing it in a browser or at the edge means the
 * next deploy ships new chunks under an old shell, and the page renders with
 * missing or duplicated markup until the copy expires. Hashed assets are the
 * opposite — their name changes with their content — so they are the only thing
 * worth caching for a year.
 */
export const DOCUMENT_CACHE_CONTROL = 'no-cache, must-revalidate';

/** Cloudflare reads `Cloudflare-CDN-Cache-Control` first and will not store a
 *  response marked `no-store`, whatever the zone's cache rules say. */
export const DOCUMENT_EDGE_CONTROL = 'no-store';

export function isDocument(request: Request, response: Response): boolean {
	const method = request.method;
	if (method !== 'GET' && method !== 'HEAD') return false;
	if ((request.headers.get('accept') ?? '').includes('text/html')) return true;
	return (response.headers.get('content-type') ?? '').includes('text/html');
}

export function applyDocumentCacheHeaders<T extends Response>(response: T): T {
	if (!response.headers.has('cache-control'))
		response.headers.set('cache-control', DOCUMENT_CACHE_CONTROL);
	if (!response.headers.has('cdn-cache-control'))
		response.headers.set('cdn-cache-control', DOCUMENT_EDGE_CONTROL);
	if (!response.headers.has('cloudflare-cdn-cache-control'))
		response.headers.set('cloudflare-cdn-cache-control', DOCUMENT_EDGE_CONTROL);
	return response;
}
