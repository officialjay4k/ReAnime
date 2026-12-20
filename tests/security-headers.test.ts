import { describe, expect, it } from 'vitest';
import { harden } from '../src/lib/server/security-headers';

const secure = new URL('https://ch.4kun.top/home');
const local = new URL('http://127.0.0.1:12000/home');

describe('security headers', () => {
	it('sets the static set on every response', () => {
		const out = harden(new Response('ok'), secure);
		expect(out.headers.get('x-content-type-options')).toBe('nosniff');
		expect(out.headers.get('referrer-policy')).toBe('strict-origin-when-cross-origin');
		expect(out.headers.get('x-frame-options')).toBe('SAMEORIGIN');
		expect(out.headers.get('permissions-policy')).toContain('camera=()');
		expect(out.headers.get('content-security-policy')).toContain("frame-ancestors 'self'");
	});

	it('adds HSTS only over TLS', () => {
		expect(harden(new Response('ok'), secure).headers.get('strict-transport-security')).toBe(
			'max-age=31536000'
		);
		expect(harden(new Response('ok'), local).headers.has('strict-transport-security')).toBe(false);
	});

	it('keeps a header the route already set', () => {
		const res = new Response('ok', { headers: { 'referrer-policy': 'no-referrer' } });
		expect(harden(res, secure).headers.get('referrer-policy')).toBe('no-referrer');
	});

	it('preserves status and body', async () => {
		const out = harden(new Response('payload', { status: 418, statusText: 'Teapot' }), secure);
		expect(out.status).toBe(418);
		expect(out.statusText).toBe('Teapot');
		expect(await out.text()).toBe('payload');
	});

	it('leaves a bodyless response bodyless', async () => {
		const out = harden(new Response(null, { status: 304 }), secure);
		expect(out.status).toBe(304);
		expect(await out.text()).toBe('');
	});
});
