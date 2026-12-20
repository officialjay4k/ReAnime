const buckets = new Map<string, number[]>();
let lastSweep = Date.now();

/**
 * Per-instance sliding window. The Cloudflare rate-limit rule is the
 * cross-instance layer; this keeps a single hot instance honest.
 */
export function rateLimit(key: string, limit: number, windowMs: number): boolean {
	const now = Date.now();
	if (now - lastSweep > 60_000) {
		for (const [k, v] of buckets)
			if (!v.length || now - v[v.length - 1] > windowMs) buckets.delete(k);
		lastSweep = now;
	}
	const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
	if (hits.length >= limit) {
		buckets.set(key, hits);
		return false;
	}
	hits.push(now);
	buckets.set(key, hits);
	return true;
}

/**
 * How many hits a window holds, without adding one. A credential check asks this
 * before it looks at the password, so a locked-out caller never reaches the hash.
 */
export function countHits(key: string, windowMs: number, now = Date.now()): number {
	return (buckets.get(key) ?? []).filter((t) => now - t < windowMs).length;
}

/** Records a hit — a guess that failed — and returns the window's new size. */
export function recordHit(key: string, windowMs: number, now = Date.now()): number {
	const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
	hits.push(now);
	buckets.set(key, hits);
	return hits.length;
}

/** Clears a window: a correct password proves the caller is not guessing. */
export function forgive(key: string): void {
	buckets.delete(key);
}

export function clientKey(request: Request, scope: string): string {
	const fwd = request.headers.get('x-forwarded-for') ?? '';
	const ip = fwd.split(',')[0].trim() || request.headers.get('cf-connecting-ip') || 'local';
	return `${scope}:${ip}`;
}

/**
 * A refusal carries what the client needs to back off honestly: how long to
 * wait, and how much room is left in the window.
 */
export type Verdict = { ok: boolean; retryAfterSecs: number; remaining: number; resetSecs: number };

export function take(key: string, limit: number, windowMs: number): Verdict {
	const now = Date.now();
	if (now - lastSweep > 60_000) {
		for (const [k, v] of buckets)
			if (!v.length || now - v[v.length - 1] > windowMs) buckets.delete(k);
		lastSweep = now;
	}
	const hits = (buckets.get(key) ?? []).filter((t) => now - t < windowMs);
	if (hits.length >= limit) {
		buckets.set(key, hits);
		const oldest = hits[0] ?? now;
		return {
			ok: false,
			retryAfterSecs: Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000)),
			remaining: 0,
			resetSecs: Math.max(1, Math.ceil((oldest + windowMs - now) / 1000))
		};
	}
	hits.push(now);
	buckets.set(key, hits);
	return {
		ok: true,
		retryAfterSecs: 0,
		remaining: limit - hits.length,
		resetSecs: Math.ceil((hits[0] + windowMs - now) / 1000)
	};
}

export type Policy = {
	scope: string;
	/** Requests allowed per window. */
	limit: number;
	windowMs: number;
	/** Writes are counted per account as well as per address; reads only per address. */
	per: 'ip' | 'user';
};

const MINUTE = 60_000;
const TEN_MINUTES = 10 * MINUTE;

/**
 * The write paths that can be used to flood a feed, a mailbox or someone else's
 * notifications. Reads are limited only where they are expensive (search), so
 * normal browsing is never throttled.
 *
 * Limits are per account for anything that needs a session, and per address for
 * the rest, so one person cannot multiply their allowance by signing up twice
 * without also changing address.
 */
export const POLICIES: [RegExp, string, Policy][] = [
	[/^\/community\/posts$/, 'POST', { scope: 'post', limit: 6, windowMs: TEN_MINUTES, per: 'user' }],
	[
		/^\/anime\/comment$/,
		'POST',
		{ scope: 'comment', limit: 12, windowMs: TEN_MINUTES, per: 'user' }
	],
	[
		/^\/community\/posts\/[^/]+\/vote$/,
		'POST',
		{ scope: 'vote', limit: 60, windowMs: MINUTE, per: 'user' }
	],
	[
		/^\/community\/comments\/[^/]+\/vote$/,
		'POST',
		{ scope: 'vote', limit: 60, windowMs: MINUTE, per: 'user' }
	],
	[/^\/anime\/comment\/like$/, 'POST', { scope: 'vote', limit: 60, windowMs: MINUTE, per: 'user' }],
	[/^\/chat\/send$/, 'POST', { scope: 'chat', limit: 20, windowMs: MINUTE, per: 'user' }],
	[/^\/chat\/react$/, 'POST', { scope: 'chat-react', limit: 60, windowMs: MINUTE, per: 'user' }],
	[/^\/messages\/send$/, 'POST', { scope: 'message', limit: 30, windowMs: MINUTE, per: 'user' }],
	[
		/^\/friends\/add$/,
		'POST',
		{ scope: 'friend-add', limit: 20, windowMs: TEN_MINUTES, per: 'user' }
	],
	[
		/^\/friends\/block$/,
		'POST',
		{ scope: 'friend-block', limit: 30, windowMs: TEN_MINUTES, per: 'user' }
	],
	[
		/^\/watch2gether\/create$/,
		'POST',
		{ scope: 'party-create', limit: 6, windowMs: TEN_MINUTES, per: 'user' }
	],
	[
		/^\/chess\/tables$/,
		'POST',
		{ scope: 'chess-open', limit: 10, windowMs: TEN_MINUTES, per: 'user' }
	],
	[/^\/card\/claim$/, 'POST', { scope: 'daily', limit: 5, windowMs: TEN_MINUTES, per: 'user' }],
	[/^\/quests\/claim$/, 'POST', { scope: 'quest', limit: 20, windowMs: TEN_MINUTES, per: 'user' }],
	[
		/^\/invites\/claim$/,
		'POST',
		{ scope: 'invite', limit: 10, windowMs: TEN_MINUTES, per: 'user' }
	],
	[
		/^\/requests\/[^/]+$/,
		'POST',
		{ scope: 'request', limit: 20, windowMs: TEN_MINUTES, per: 'user' }
	],
	[
		/^\/support\/tickets$/,
		'POST',
		{ scope: 'ticket', limit: 3, windowMs: 60 * MINUTE, per: 'user' }
	],
	[/^\/watch\/lease$/, 'POST', { scope: 'lease', limit: 60, windowMs: TEN_MINUTES, per: 'user' }],
	[
		/^\/watch\/progress$/,
		'POST',
		{ scope: 'progress', limit: 120, windowMs: TEN_MINUTES, per: 'user' }
	],
	[/^\/search$/, 'GET', { scope: 'search', limit: 120, windowMs: MINUTE, per: 'ip' }],
	[
		/^\/admin\/import$/,
		'POST',
		{ scope: 'admin-import', limit: 5, windowMs: TEN_MINUTES, per: 'user' }
	]
];

export function policyFor(method: string, path: string): Policy | null {
	for (const [re, verb, policy] of POLICIES) {
		if (verb === method && re.test(path)) return policy;
	}
	return null;
}

/**
 * `cf-connecting-ip` is set by Cloudflare and cannot be forged through it; a raw
 * `x-forwarded-for` can be, so it is only used when the request came through a
 * proxy we run (`TRUST_PROXY`), and only its first hop.
 */
export function addressOf(request: Request): string {
	const cf = request.headers.get('cf-connecting-ip');
	if (cf) return cf.trim();
	if (process.env.TRUST_PROXY === '1') {
		const fwd = request.headers.get('x-forwarded-for') ?? '';
		const hop = fwd.split(',')[0].trim();
		if (hop) return hop;
	}
	return request.headers.get('x-real-ip')?.trim() || 'local';
}
