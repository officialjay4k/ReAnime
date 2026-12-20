/**
 * Egress relay for the provider API.
 *
 * Six provider sites answer Render's datacenter IP with a Cloudflare challenge.
 * The API runs on a Worker too, but its outbound requests come from Cloudflare's
 * own edge, which those sites serve. This relay is that path: a fetch on the
 * caller's behalf, restricted to the provider hosts so it cannot be used as an
 * open proxy.
 *
 *   GET  /?url=https%3A%2F%2Fpahenime.com%2Fapi%2Fcatalog%2Ffind
 *   POST /?url=... with the original body and content-type
 */

interface Env {
        ALLOW_HOSTS?: string;
        UPSTREAM_TIMEOUT_MS?: string;
        SCRAPERAPI_KEY?: string;
        SCRAPINGBEE_KEY?: string;
}

const DEFAULT_HOSTS = [
        "anihq.cc",
        "reanime.to",
        "flixcloud.cc",
        "anikototv.to",
        "anikototv.bz",
        "animegg.org",
        "animenosub.to",
        "animesalt.cx",
        "anizone.to",
        "pahenime.com",
        "kaa.al",
        "anime-dunya.com",
        "animeonsen.xyz",
        "anipm.pk",
        "animeheaven.me",
        "mmani.bluesagenaturals.com",
        "play.anien.top",
        "anilist.co",
        "api.jikan.moe",
        "ani.zip",
        "arm.haglund.dev",
        "graphql.anilist.co"
];

const UA =
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/152.0.0.0 Safari/537.36";

const allowed = (env: Env, hostname: string): boolean => {
        const list = (env.ALLOW_HOSTS ?? "").trim()
                ? (env.ALLOW_HOSTS as string).split(",").map((host) => host.trim().toLowerCase()).filter(Boolean)
                : DEFAULT_HOSTS;
        const host = hostname.toLowerCase();
        return list.some((entry) => host === entry || host.endsWith(`.${entry}`));
};

const json = (body: unknown, status = 200): Response =>
        new Response(JSON.stringify(body), {
                status,
                headers: { "content-type": "application/json", "access-control-allow-origin": "*" }
        });


/**
 * ScraperAPI on the caller's behalf. The key lives here as a Worker secret, so the
 * provider API never holds it.
 *
 * render=false unless the caller asks for it: rendering costs five credits against
 * one, and the provider pages this fetches are server-rendered already.
 */
async function paidFetch(
        request: Request,
        env: Env,
        target: URL,
        engine: "scraperapi" | "scrapingbee"
): Promise<Response> {
        const key = (engine === "scraperapi" ? env.SCRAPERAPI_KEY : env.SCRAPINGBEE_KEY ?? "").trim();
        if (!key) return json({ error: `${engine === "scraperapi" ? "SCRAPERAPI_KEY" : "SCRAPINGBEE_KEY"} is not configured` }, 500);

        const query = new URL(request.url).searchParams;
        const render = query.get("render") === "1";
        const premium = query.get("premium") === "1";
        const method = (request.method || "GET").toUpperCase();

        const call =
                engine === "scraperapi"
                        ? new URL("https://api.scraperapi.com/")
                        : new URL("https://app.scrapingbee.com/api/v1/");
        call.searchParams.set("api_key", key);
        call.searchParams.set("url", target.toString());
        if (engine === "scraperapi") {
                call.searchParams.set("render", render ? "true" : "false");
                if (premium) call.searchParams.set("premium_proxy", "true");
        } else {
                call.searchParams.set("render_js", render ? "true" : "false");
                call.searchParams.set("premium_proxy", premium ? "true" : "false");
        }

        const headers = new Headers({ accept: "application/json, text/html;q=0.9, */*;q=0.8" });
        const contentType = request.headers.get("content-type");
        if (contentType) headers.set("content-type", contentType);

        let body: ArrayBuffer | undefined;
        if (method !== "GET" && method !== "HEAD") {
                body = await request.arrayBuffer();
                call.searchParams.set("method", method);
        }

        const started = Date.now();
        try {
                const upstream = await fetch(call.toString(), {
                        method: "GET",
                        headers,
                        signal: AbortSignal.timeout(60_000)
                });
                if (!upstream.ok) {
                        const preview = await upstream.clone().text();
                        console.log(
                                JSON.stringify({ engine, status: upstream.status, target: target.toString(), preview: preview.slice(0, 240) })
                        );
                }

                const out = new Response(upstream.body, {
                        status: upstream.status,
                        headers: {
                                "content-type": upstream.headers.get("content-type") ?? "application/octet-stream",
                                "access-control-allow-origin": "*",
                                "x-relay-engine": engine,
                                "x-relay-render": render ? "true" : "false",
                                "x-relay-status": String(upstream.status),
                                "x-scraper-credits": upstream.headers.get("sa-credit-count") ?? "",
                                "x-relay-ms": String(Date.now() - started),
                                "cache-control": "no-store"
                        }
                });
                return out;
        } catch (error) {
                return json(
                        { error: error instanceof Error ? error.message : String(error), engine },
                        502
                );
        }
}

export default {
        async fetch(request: Request, env: Env): Promise<Response> {
                if (new URL(request.url).searchParams.get("debug") === "2") {
                        console.log(
                                JSON.stringify({
                                        method: request.method,
                                        url: request.url.slice(0, 400),
                                        headers: Object.fromEntries([...request.headers].map(([k, v]) => [k, v.slice(0, 120)]))
                                })
                        );
                }

                if (request.method === "OPTIONS") {
                        return new Response(null, {
                                status: 204,
                                headers: {
                                        "access-control-allow-origin": "*",
                                        "access-control-allow-methods": "GET,POST,HEAD,OPTIONS",
                                        "access-control-allow-headers": "*"
                                }
                        });
                }

                const url = new URL(request.url);
                const raw = url.searchParams.get("url");
                if (!raw) return json({ error: "missing url" }, 400);

                // Some clients normalise a query string by re-encoding it, which leaves
                // the target double-encoded. One extra decode restores it.
                let target = raw;
                try {
                        new URL(target);
                } catch {
                        try {
                                target = decodeURIComponent(target);
                        } catch {
                                /* leave it as it arrived and let the parse below fail */
                        }
                }

                let parsed: URL;
                try {
                        parsed = new URL(target);
                } catch (error) {
                        console.log(JSON.stringify({ invalid_target: target.slice(0, 300), raw: raw.slice(0, 300), error: String(error).slice(0, 80) }));
                        return json({ error: "invalid url" }, 400);
                }
                if (!/^https?:$/.test(parsed.protocol)) return json({ error: "unsupported protocol" }, 400);
                if (!allowed(env, parsed.hostname)) return json({ error: `host not allowed: ${parsed.hostname}` }, 403);

                const engine = url.searchParams.get("engine");
                if (engine === "scraperapi") return paidFetch(request, env, parsed, "scraperapi");
                if (engine === "scrapingbee") return paidFetch(request, env, parsed, "scrapingbee");

                const timeout = Number(env.UPSTREAM_TIMEOUT_MS ?? 25_000);
                // The caller's UA is deliberately not forwarded: Node's fetch sends
                // "undici", and the challenged sites answer that with a challenge page
                // regardless of where the request comes from.
                const headers = new Headers({
                        "user-agent": UA,
                        accept: request.headers.get("accept") ?? "*/*",
                        "accept-language": "en-US,en;q=0.9"
                });
                const contentType = request.headers.get("content-type");
                if (contentType) headers.set("content-type", contentType);
                const referer = request.headers.get("referer");
                if (referer) headers.set("referer", referer);

                const body =
                        request.method === "GET" || request.method === "HEAD" ? undefined : await request.arrayBuffer();

                try {
                        const upstream = await fetch(parsed.toString(), {
                                method: request.method,
                                headers,
                                body,
                                redirect: "follow",
                                signal: AbortSignal.timeout(timeout)
                        });

                        if (url.searchParams.get("debug") === "1") {
                                const text = await upstream.text();
                                console.log(
                                        JSON.stringify({
                                                colo: (request.cf as { colo?: string } | undefined)?.colo,
                                                target: parsed.toString(),
                                                status: upstream.status,
                                                preview: text.slice(0, 120)
                                        })
                                );
                                return json({
                                        colo: (request.cf as { colo?: string } | undefined)?.colo ?? null,
                                        country: (request.cf as { country?: string } | undefined)?.country ?? null,
                                        target: parsed.toString(),
                                        sent: Object.fromEntries(headers.entries()),
                                        status: upstream.status,
                                        contentType: upstream.headers.get("content-type"),
                                        preview: text.slice(0, 160)
                                });
                        }

                        const out = new Response(upstream.body, {
                                status: upstream.status,
                                headers: {
                                        "content-type": upstream.headers.get("content-type") ?? "application/octet-stream",
                                        "access-control-allow-origin": "*",
                                        "x-relay-host": parsed.hostname,
                                        "x-relay-status": String(upstream.status),
                                        "x-relay-colo": (request.cf as { colo?: string } | undefined)?.colo ?? "",
                                        "cache-control": "no-store"
                                }
                        });
                        return out;
                } catch (error) {
                        return json(
                                {
                                        error: error instanceof Error ? error.message : String(error),
                                        host: parsed.hostname
                                },
                                502
                        );
                }
        }
};
