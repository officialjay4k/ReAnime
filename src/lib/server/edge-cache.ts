// Kept dependency-free: the liveness route imports it through the store, and every
// module in that graph is parsed before a cold isolate can answer.
let edgeCache: Cache | null = null;

export const setEdgeCache = (cache?: Cache): void => {
	edgeCache = cache ?? null;
};

export const getEdgeCache = (): Cache | null => edgeCache;
