import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

/**
 * Proxy tokens.
 *
 * The stream relay has to fetch whatever URL a provider handed us, which is the
 * classic open-proxy footgun: `/api/v1/stream/manifest?u=<any url>` would let
 * anyone use this deployment as an anonymous fetcher. Every relay URL therefore
 * carries an HMAC over its parameters, and the handler refuses anything it did
 * not sign itself.
 *
 * The key comes from `STREAM_TOKEN_SECRET`, then `STREAM_SIGNING_SECRET`, then
 * `DATABASE_URL` (stable per deployment), and finally a per-process random key,
 * which keeps local dev working without configuration.
 */
let ephemeral = '';
let secretOverride: string | null = null;

// Workers keep secrets out of process.env at module scope, so the request hands
// the value in. Without a shared key every isolate signs with its own random one
// and relay URLs fail verification with 403.
export const setStreamSecret = (value?: string): void => {
	secretOverride = value?.trim() || null;
};

const key = (): string =>
	secretOverride ||
	process.env.STREAM_TOKEN_SECRET?.trim() ||
	process.env.STREAM_SIGNING_SECRET?.trim() ||
	process.env.DATABASE_URL?.trim() ||
	(ephemeral ||= randomBytes(32).toString('hex'));

/** The same key the relay signs with, for cookies that must verify across isolates. */
export const secretKey = (): string => key();

export const b64 = (value: string): string => Buffer.from(value, 'utf8').toString('base64url');
export const unb64 = (value: string): string => Buffer.from(value, 'base64url').toString('utf8');

const mac = (payload: string): string =>
	createHmac('sha256', key()).update(payload).digest('base64url').slice(0, 32);

/** Build `u=…&k=…&r=…&s=…` for one relay request. `u` must already be base64url. */
export function signQuery(u: string, k = '', r = ''): string {
	const parts = [`u=${u}`];
	if (k) parts.push(`k=${k}`);
	if (r) parts.push(`r=${r}`);
	parts.push(`s=${mac(`${u}|${k}|${r}`)}`);
	return parts.join('&');
}

/** True when the query was signed by this deployment. */
export function verifyQuery(params: URLSearchParams): boolean {
	const u = params.get('u') ?? '';
	if (!u) return false;
	const expected = mac(`${u}|${params.get('k') ?? ''}|${params.get('r') ?? ''}`);
	const given = params.get('s') ?? '';
	const a = Buffer.from(expected);
	const b = Buffer.from(given);
	return a.length === b.length && timingSafeEqual(a, b);
}
