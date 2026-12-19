/**
 * Where this code is running. Both edges compress responses and both recycle
 * instances aggressively, so warmup work that pays off in a long-lived Node
 * process is a per-request cost on a Worker.
 */
const ua = () => globalThis.navigator?.userAgent ?? '';

/** Cloudflare Workers identify themselves in the user agent. */
export const isWorker = (): boolean => /Cloudflare-Workers/i.test(ua());

/** Vercel functions run on Node, but the platform compresses and caches for us. */
export const isVercel = (): boolean => Boolean(process.env.VERCEL);

/** An edge/CDN already compresses text responses for us. */
export const compressesUpstream = (): boolean => isVercel() || isWorker();
