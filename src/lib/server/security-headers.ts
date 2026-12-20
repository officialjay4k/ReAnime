// Headers a browser needs to refuse the cheap attacks: MIME sniffing, cross-origin
// referrer leakage, framing, and unwanted device permissions. The CSP is deliberately
// narrow — `frame-ancestors`, `base-uri` and `object-src` only. A script-src policy
// would have to allow Svelte's inline bootstrap and the media hosts, and a policy
// that has to be loosened that far protects little while risking playback.
const STATIC_HEADERS: Record<string, string> = {
	'x-content-type-options': 'nosniff',
	'referrer-policy': 'strict-origin-when-cross-origin',
	'x-frame-options': 'SAMEORIGIN',
	'permissions-policy': 'geolocation=(), microphone=(), camera=(), payment=(), usb=()',
	'content-security-policy': "frame-ancestors 'self'; base-uri 'self'; object-src 'none'"
};

// Only meaningful over TLS, and a browser ignores it on http, so it is added by scheme
// rather than unconditionally: a local `http://127.0.0.1` run should not teach the
// browser to upgrade that host later.
const HSTS = 'max-age=31536000';

export function harden(response: Response, url: URL): Response {
	const headers = new Headers(response.headers);
	for (const [name, value] of Object.entries(STATIC_HEADERS)) {
		if (!headers.has(name)) headers.set(name, value);
	}
	if (url.protocol === 'https:' && !headers.has('strict-transport-security')) {
		headers.set('strict-transport-security', HSTS);
	}
	return new Response(response.body, {
		status: response.status,
		statusText: response.statusText,
		headers
	});
}
