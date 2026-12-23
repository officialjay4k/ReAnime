/**
 * Upstash Redis over its REST API, used to keep sessions durable.
 *
 * A Worker's socket belongs to the request that opened it, so the Postgres pooler
 * hands out one connection per request and sometimes takes minutes to do it. A
 * sign-in wrote its session row, the flush ran out of time waiting for the
 * commit, and every later request answered 401 for a cookie that was still valid.
 * Redis is one HTTPS call with no pool and no handshake, so the session exists as
 * soon as the response that created it leaves.
 *
 * Postgres stays the document store. Sessions are mirrored here and read back
 * only when the local copy does not know the token, so the common path is
 * unchanged and the slow one no longer logs the reader out.
 */

const endpoint = (): string =>
	(process.env.UPSTASH_REDIS_REST_URL ?? '').trim().replace(/\/+$/, '');
const token = (): string => (process.env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();

export const upstashEnabled = (): boolean => Boolean(endpoint() && token());

/**
 * One Redis round trip gets this long before the caller falls back to Postgres.
 *
 * Five seconds was the old value, which every path that speaks to Upstash paid when
 * it was not answering. A healthy REST call is tens of milliseconds, so the timeout
 * only needs to cover a slow-but-alive reply.
 */
export const REDIS_TIMEOUT_MS = Number(process.env.REDIS_TIMEOUT_MS ?? 1_500);

/** Sends one command as a JSON array, which needs no URL encoding of the payload. */
export async function redis<T = unknown>(command: (string | number)[]): Promise<T | null> {
	if (!upstashEnabled()) return null;
	// A REST call that never answers must not become the request's answer: the store
	// has a Postgres floor underneath, and five seconds is long enough for a healthy
	// round trip and short enough that the page still renders.
	const res = await fetch(endpoint(), {
		method: 'POST',
		headers: {
			authorization: `Bearer ${token()}`,
			'content-type': 'application/json'
		},
		body: JSON.stringify(command),
		signal: AbortSignal.timeout(REDIS_TIMEOUT_MS)
	});
	if (!res.ok) throw new Error(`upstash ${res.status}`);
	const body = (await res.json()) as { result?: T; error?: string };
	if (body.error) throw new Error(`upstash: ${body.error}`);
	return body.result ?? null;
}

export const SESSION_PREFIX = 'reanime:session:';
/** The cookie lives 30 days; the row it points at should not outlive it. */
export const SESSION_TTL_SECONDS = 30 * 86_400;

export interface MirroredSession {
	user_id: string;
	created_at: string;
}

export async function putSession(
	sessionToken: string,
	userId: string,
	createdAt: string
): Promise<void> {
	const row: MirroredSession = { user_id: userId, created_at: createdAt };
	// The mirror is a convenience: the session row lives in the document, so a mirror
	// that refuses (a rotated token answers 403 here) must not fail the sign-in that
	// created it.
	await redis([
		'SET',
		SESSION_PREFIX + sessionToken,
		JSON.stringify(row),
		'EX',
		SESSION_TTL_SECONDS
	]).catch(() => null);
}

export async function getSession(sessionToken: string): Promise<MirroredSession | null> {
	const raw = await redis<string>(['GET', SESSION_PREFIX + sessionToken]).catch(() => null);
	if (!raw) return null;
	try {
		const parsed = JSON.parse(raw) as Partial<MirroredSession>;
		if (!parsed?.user_id) return null;
		return {
			user_id: String(parsed.user_id),
			created_at: String(parsed.created_at ?? new Date().toISOString())
		};
	} catch {
		return null;
	}
}

export async function dropSession(sessionToken: string): Promise<void> {
	await redis(['DEL', SESSION_PREFIX + sessionToken]).catch(() => null);
}

export async function pingRedis(): Promise<boolean> {
	try {
		return (await redis<string>(['PING'])) === 'PONG';
	} catch {
		return false;
	}
}
