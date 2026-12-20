/**
 * Snapshots the ReAnime document store to R2.
 *
 * Production keeps one JSON document in Upstash Redis — accounts, sessions,
 * comments, progress, credits, XP — and every write rewrites it whole. Redis is
 * durable, but durability is not a backup: a bad write, an expired plan or a
 * deleted database takes the only copy with it. This worker copies the document
 * and the session mirror to R2 every six hours and keeps thirty days of copies.
 *
 * The snapshot is deliberately self-contained: restoring means one `SET` of the
 * document plus the session keys, with no other service in the loop.
 */

interface Env {
        BACKUPS: R2Bucket;
        UPSTASH_REDIS_REST_URL?: string;
        UPSTASH_REDIS_REST_TOKEN?: string;
        SCHEMA?: string;
        RETENTION_DAYS?: string;
}

interface Snapshot {
        taken_at: string;
        schema: string;
        version: number;
        counts: Record<string, number>;
        sessions_mirrored: number;
        doc: unknown;
        sessions: Record<string, unknown>;
}

const SESSION_PREFIX = 'reanime:session:';
const LATEST_KEY = 'latest.json';

const endpoint = (env: Env): string =>
        (env.UPSTASH_REDIS_REST_URL ?? '').trim().replace(/\/+$/, '');
const token = (env: Env): string => (env.UPSTASH_REDIS_REST_TOKEN ?? '').trim();

async function redis<T = unknown>(env: Env, command: (string | number)[]): Promise<T> {
        const url = endpoint(env);
        if (!url || !token(env)) throw new Error('upstash is not configured');
        const res = await fetch(url, {
                method: 'POST',
                headers: {
                        authorization: `Bearer ${token(env)}`,
                        'content-type': 'application/json'
                },
                body: JSON.stringify(command)
        });
        const body = (await res.json()) as { result?: T; error?: string };
        if (!res.ok || body.error) throw new Error(body.error ?? `upstash ${res.status}`);
        return body.result as T;
}

const schemaOf = (env: Env): string => (env.SCHEMA ?? 'reanime').trim() || 'reanime';

/** Every `reanime:session:*` key and its value, walked with SCAN so a large
 * session table never arrives in one reply. */
async function readSessions(env: Env): Promise<Record<string, unknown>> {
        const sessions: Record<string, unknown> = {};
        let cursor = '0';
        do {
                const [next, keys] = await redis<[string, string[]]>(env, [
                        'SCAN',
                        cursor,
                        'MATCH',
                        `${SESSION_PREFIX}*`,
                        'COUNT',
                        500
                ]);
                cursor = next;
                if (!keys.length) continue;
                const values = await redis<(string | null)[]>(env, ['MGET', ...keys]);
                keys.forEach((key, index) => {
                        const raw = values[index];
                        if (!raw) return;
                        try {
                                sessions[key.slice(SESSION_PREFIX.length)] = JSON.parse(raw);
                        } catch {
                                sessions[key.slice(SESSION_PREFIX.length)] = raw;
                        }
                });
        } while (cursor !== '0');
        return sessions;
}

/** Array collections report their length, object collections their key count, so a
 * snapshot says at a glance whether it holds the accounts it should. */
function countsOf(doc: Record<string, unknown>): Record<string, number> {
        const counts: Record<string, number> = {};
        for (const [key, value] of Object.entries(doc)) {
                if (Array.isArray(value)) counts[key] = value.length;
                else if (value && typeof value === 'object') counts[key] = Object.keys(value).length;
        }
        return counts;
}

const hex = (buffer: ArrayBuffer): string =>
        [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, '0')).join('');

const stamp = (date: Date): string => date.toISOString().replace(/:/g, '-').replace(/\.\d+Z$/, 'Z');

export async function snapshot(env: Env): Promise<{ key: string; version: number; counts: Record<string, number> }> {
        const schema = schemaOf(env);
        const raw = await redis<string | null>(env, ['GET', `reanime:doc:${schema}`]);
        // A missing document is a broken read, not an empty site: writing it would
        // replace the last good snapshot with nothing.
        if (!raw) throw new Error(`no document at reanime:doc:${schema}`);

        const stored = JSON.parse(raw) as { version?: number; doc?: Record<string, unknown> };
        const doc = stored.doc ?? {};
        const counts = countsOf(doc);
        const sessions = await readSessions(env);

        const body: Snapshot = {
                taken_at: new Date().toISOString(),
                schema,
                version: Number(stored.version) || 0,
                counts,
                sessions_mirrored: Object.keys(sessions).length,
                doc,
                sessions
        };
        const text = JSON.stringify(body);
        const sha256 = hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text)));
        const key = `snapshots/${stamp(new Date())}.json`;
        const customMetadata = {
                version: String(body.version),
                users: String(counts.users ?? 0),
                sessions: String(body.sessions_mirrored),
                sha256
        };

        await env.BACKUPS.put(key, text, { customMetadata });
        await env.BACKUPS.put(LATEST_KEY, text, { customMetadata });
        return { key, version: body.version, counts };
}

/** Deletes snapshots past the retention window; `latest.json` is never pruned. */
export async function prune(env: Env, now = Date.now()): Promise<number> {
        const days = Number(env.RETENTION_DAYS ?? 30);
        const cutoff = now - Math.max(1, days) * 86_400_000;
        const listed = await env.BACKUPS.list({ prefix: 'snapshots/' });
        const stale = listed.objects.filter((object) => object.uploaded.getTime() < cutoff);
        if (!stale.length) return 0;
        await env.BACKUPS.delete(stale.map((object) => object.key));
        return stale.length;
}

/** Reads the marker key and the document version straight from Redis, so a value
 * written before a redeploy can be read back by a fresh isolate. */
async function probe(env: Env): Promise<Response> {
        const schema = schemaOf(env);
        try {
                const marker = await redis<string | null>(env, ['GET', 'reanime:probe:persistence']);
                const version = await redis<string | null>(env, ['GET', `reanime:doc:${schema}:version`]);
                const ttl = await redis<number>(env, ['TTL', 'reanime:probe:persistence']);
                return Response.json({ ok: true, marker, version: Number(version) || 0, ttl });
        } catch (error: unknown) {
                return Response.json(
                        { ok: false, error: error instanceof Error ? error.message : String(error) },
                        { status: 500 }
                );
        }
}

async function report(env: Env): Promise<Response> {
        const listed = await env.BACKUPS.list({ prefix: 'snapshots/' });
        const latest = await env.BACKUPS.head(LATEST_KEY);
        const body = {
                ok: true,
                snapshots: listed.objects.length,
                latest: latest
                        ? {
                                        uploaded: latest.uploaded.toISOString(),
                                        version: latest.customMetadata?.version ?? null,
                                        users: latest.customMetadata?.users ?? null,
                                        sessions: latest.customMetadata?.sessions ?? null,
                                        sha256: latest.customMetadata?.sha256 ?? null
                                }
                        : null,
                cron: '0 */6 * * *',
                retention_days: Number(env.RETENTION_DAYS ?? 30)
        };
        return Response.json(body);
}

export default {
        async scheduled(_event: ScheduledController, env: Env, ctx: ExecutionContext): Promise<void> {
                ctx.waitUntil(
                        snapshot(env)
                                .then((result) => prune(env).then((pruned) => ({ result, pruned })))
                                .then(({ result, pruned }) => {
                                        console.log('backup', JSON.stringify({ ...result, pruned }));
                                })
                                .catch((error: unknown) => {
                                        console.error('backup failed', error instanceof Error ? error.message : error);
                                })
                );
        },

        async fetch(request: Request, env: Env): Promise<Response> {
                const url = new URL(request.url);
                if (url.searchParams.has('status')) return report(env);
                if (url.searchParams.has('probe')) return probe(env);
                try {
                        const result = await snapshot(env);
                        const pruned = await prune(env);
                        return Response.json({ ok: true, ...result, pruned });
                } catch (error: unknown) {
                        return Response.json(
                                { ok: false, error: error instanceof Error ? error.message : String(error) },
                                { status: 500 }
                        );
                }
        }
};
