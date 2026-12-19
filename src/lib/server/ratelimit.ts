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

export function clientKey(request: Request, scope: string): string {
	const fwd = request.headers.get('x-forwarded-for') ?? '';
	const ip = fwd.split(',')[0].trim() || request.headers.get('cf-connecting-ip') || 'local';
	return `${scope}:${ip}`;
}
