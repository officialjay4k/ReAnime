/**
 * Keeps the Anivexa API on Render awake.
 *
 * Render suspends a free web service after fifteen idle minutes, and the first
 * request afterwards pays the whole cold start — forty seconds of a player with
 * nothing to show. A Cron Trigger is free and fires to the minute, so this worker
 * asks the catalogue endpoint every ten minutes and lets the instance stay warm.
 *
 * The target is `/map/16498`: the cheapest route that still does real work, so the
 * ping warms the process rather than a static path.
 */

const TARGET = 'https://anivexa-api-v8f4.onrender.com/map/16498';
/** Where the last ping is recorded, so a missed schedule is visible from outside. */
const BEAT_KEY = 'reanime:keeper:last';

interface Ping {
        ok: boolean;
        status: number;
        ms: number;
        at: string;
        error?: string;
}

interface Env {
        UPSTASH_REDIS_REST_URL?: string;
        UPSTASH_REDIS_REST_TOKEN?: string;
}

async function record(env: Env, beat: Ping): Promise<void> {
        const url = env.UPSTASH_REDIS_REST_URL?.trim();
        const token = env.UPSTASH_REDIS_REST_TOKEN?.trim();
        if (!url || !token) return;
        try {
                await fetch(url, {
                        method: 'POST',
                        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
                        // A heartbeat older than a day says nothing; the cron rewrites it every ten minutes.
                        body: JSON.stringify(['SET', BEAT_KEY, JSON.stringify(beat), 'EX', 86_400])
                });
        } catch {
                /* a missed heartbeat must not fail the ping */
        }
}


async function ping(): Promise<Ping> {
        const started = Date.now();
        try {
                const res = await fetch(TARGET, {
                        headers: { 'user-agent': 'ReAnime/1.0 (+keep-alive)' },
                        signal: AbortSignal.timeout(90_000)
                });
                return { ok: res.ok, status: res.status, ms: Date.now() - started, at: new Date().toISOString() };
        } catch (err) {
                return {
                        ok: false,
                        status: 0,
                        ms: Date.now() - started,
                        at: new Date().toISOString(),
                        error: (err as Error)?.message ?? 'fetch failed'
                };
        }
}

export default {
        async scheduled(_event: ScheduledEvent, env: Env, ctx: ExecutionContext): Promise<void> {
                ctx.waitUntil(ping().then((beat) => record(env, beat)));
        },

        // A manual request reports the last ping, so the schedule can be checked
        // without waiting for the next tick.
        async fetch(_request: Request, env: Env): Promise<Response> {
                const result = await ping();
                await record(env, result);
                return new Response(JSON.stringify(result, null, 2), {
                        status: result.ok ? 200 : 502,
                        headers: { 'content-type': 'application/json' }
                });
        }
};
