// Kept dependency-free: the liveness route imports it through the store, and every
// module in that graph is parsed before a cold isolate can answer.
let edgeCache: Cache | null = null;

export const setEdgeCache = (cache?: Cache): void => {
	edgeCache = cache ?? null;
};

export const getEdgeCache = (): Cache | null => edgeCache;

/**
 * Hit rate is the number that says whether the colo cache is doing its job, so
 * every read goes through here and is counted. `/api/v1/health` reports it.
 */
export const edgeMetrics = { hits: 0, misses: 0, sets: 0, errors: 0 };

export async function edgeGet(key: string): Promise<Response | null> {
	const cache = edgeCache;
	if (!cache) return null;
	try {
		const hit = await cache.match(key);
		if (hit) edgeMetrics.hits++;
		else edgeMetrics.misses++;
		return hit ?? null;
	} catch {
		edgeMetrics.errors++;
		return null;
	}
}

export async function edgePut(key: string, response: Response): Promise<void> {
	const cache = edgeCache;
	if (!cache) return;
	try {
		await cache.put(key, response);
		edgeMetrics.sets++;
	} catch {
		edgeMetrics.errors++;
	}
}
