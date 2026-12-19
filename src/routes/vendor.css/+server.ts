import type { RequestHandler } from './$types';

// The old path was cached at the edge for a year while it served gzip bytes with
// the content-encoding header stripped, so it can never be repaired in place.
export const GET: RequestHandler = () =>
new Response(null, { status: 301, headers: { location: '/assets/vendor.css' } });
