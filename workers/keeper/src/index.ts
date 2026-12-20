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

interface Ping {
        ok: boolean;
        status: number;
        ms: number;
        at: string;
        error?: string;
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
        async scheduled(_event: ScheduledEvent, _env: unknown, ctx: ExecutionContext): Promise<void> {
                ctx.waitUntil(ping());
        },

        // A manual request reports the last ping, so the schedule can be checked
        // without waiting for the next tick.
        async fetch(): Promise<Response> {
                const result = await ping();
                return new Response(JSON.stringify(result, null, 2), {
                        status: result.ok ? 200 : 502,
                        headers: { 'content-type': 'application/json' }
                });
        }
};
