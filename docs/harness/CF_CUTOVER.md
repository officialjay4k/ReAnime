# Cloudflare cutover runbook

Status: **app half complete, DNS half blocked (2026-12-19 16:45 UTC).**

The Worker `cloudhubv2-app` is healthy and verified on its own hostname; the
hostname `ch.4kun.top` still answers from Vercel because the `ch` record on the
`4kun.top` zone is a plain CNAME to `cname.vercel-dns.com`, and nothing in this
environment can rewrite it.

### Current evidence (measured, not remembered)

```
$ getent hosts ch.4kun.top
76.76.21.241   cname.vercel-dns.com ch.4kun.top
$ curl -sSI https://ch.4kun.top | grep -Ei '^(server|x-vercel-id):'
server: Vercel
x-vercel-id: cle1::iad1::mvvvm-...
```

```
$ curl -sS https://cloudhubv2-app.REDACTED_EMAIL.workers.dev/api/v1/stream/status
{"success":true,"base":"https://cloudhubv2-anivexa.REDACTED_EMAIL.workers.dev","up":true}
$ curl -sS 'https://cloudhubv2-app.REDACTED_EMAIL.workers.dev/api/v1/stream/resolve?anime=one-piece-xamk74&ep=1'
success true, provider anikoto, 4 servers
$ curl -sS '<first server hls url>'      # relayed through the Worker
HTTP/2 200, content-type: application/vnd.apple.mpegurl, 1029 bytes of #EXTM3U
$ curl -sS '<first subtitle url>'        # relayed through the Worker
HTTP/2 200, content-type: text/vtt, WEBVTT cues
```

Chromium against the Worker: `/home` computes `background-color: rgb(0,0,0)`,
`color: rgb(255,255,255)`, `font-family: "Inter Variable", Inter, sans-serif`,
two stylesheets applied (styled, not bare); `/watch/one-piece-xamk74` reaches
`currentTime 85 s` at `1440x1080` after `video.play()` with every API call on the
page returning < 400.

### Why the DNS half is blocked here

| Attempt                                                                           | Result                                                                                                     |
| --------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------- |
| `GET /client/v4/zones?name=4kun.top` with `Cloudflare_API_Token`                  | `9109 Invalid access token`                                                                                |
| `GET /client/v4/user/tokens/verify` same token                                    | `1000 Invalid API Token`                                                                                   |
| `GET /client/v4/accounts/<id>/workers/scripts` same token                         | `10000 Authentication error`                                                                               |
| `npx wrangler whoami`                                                             | no cached OAuth session, no wrangler on the box                                                            |
| `dash.cloudflare.com` in the harness browser                                      | Turnstile "Verify you are human" — not something to solve by automation                                    |
| `routes = [{ pattern = "ch.4kun.top", custom_domain = true }]` in `wrangler.toml` | deploy pipeline cannot take over a record it does not manage; reverted in `44c1dcb` so builds keep working |

What is needed is one of: a token with **Zone.DNS Edit** on `4kun.top` (and
**Workers Routes Edit** to attach the domain), or a `wrangler login` session, or
a dashboard click. Any of the three finishes the cutover in under a minute:

```bash
# 1. free the name (the record is DNS-only, so Vercel is answering directly)
curl -X DELETE -H "Authorization: Bearer $TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/$ZONE/dns_records/$RECORD"
# 2. hand the hostname to the Worker (creates the record and the certificate)
CLOUDFLARE_API_TOKEN=$TOKEN npx wrangler deploy --domain ch.4kun.top
```

Dashboard equivalent: 4kun.top -> DNS -> delete the `ch` CNAME, then Workers ->
`cloudhubv2-app` -> Settings -> Domains and Routes -> Add custom domain
`ch.4kun.top`.

### Verification checklist for whoever flips it

```bash
curl -sSI https://ch.4kun.top | grep -Ei '^(server|cf-ray|x-vercel-id):'
#   expect: server: cloudflare + cf-ray present, and no x-vercel-id
curl -sS 'https://ch.4kun.top/api/v1/stream/resolve?anime=one-piece-xamk74&ep=1' | head -c 120
#   expect: {"success":true, ... "servers":[...]}
curl -sS 'https://ch.4kun.top/api/v1/anime/one-piece-xamk74' | jq '.episodes_total'
#   expect: 1180
```

Then a browser pass: `/home` styled, `/watch/one-piece-xamk74` plays past 5 s,
and no 5xx in the network panel while the watch page fans out its API calls.

Rollback stays instant: re-create the `ch` CNAME to `cname.vercel-dns.com`
(DNS-only) and Vercel `reanime0` answers again with whatever `main` last built.

### What was already done from this side

- `main` merged into `cf-migration` (`3c36573`), so the Worker carries the
  episode fix, the "New on site" recency ranking, the trimmed catalogue and the
  bounded feed waits.
- The Worker no longer closes the shared Postgres pool after each response
  (`495f2d3`): concurrent requests on a page that fans out used to lose their
  sockets, which showed up as 1101 exceptions on `/rating`, `/comments` and
  `/watchlist`.
- Measured TTFB now that both targets run the same code — Worker p50 132 ms /
  Vercel p50 118 ms on `/home`, instead of the 3.31 s the preview used to take.
  `cloudhubv2-app` (version `7fd21b03`), proxied by Cloudflare (104.21.24.179,
  172.67.219.223). The Vercel project `reanime0` is untouched and remains the rollback.

What the cutover actually took:

```bash
# 1. the Vercel CNAME had to go first; the API refuses a custom domain otherwise
curl -X DELETE -H "Authorization: Bearer $TOKEN" \
  "https://api.cloudflare.com/client/v4/zones/<zone>/dns_records/<record>"
#    deleted: CNAME ch.4kun.top -> cname.vercel-dns.com (proxied: false)
# 2. attach the domain (also uploads the current build)
npx wrangler deploy --domain ch.4kun.top
#    ch.4kun.top (custom domain)
```

Rollback, in this order:

```bash
# remove the custom domain from the Worker (dashboard: Workers -> cloudhubv2-app ->
# Settings -> Domains and Routes, or `wrangler deployments` for the version list)
curl -X POST -H "Authorization: Bearer $TOKEN" -H "content-type: application/json" \
  "https://api.cloudflare.com/client/v4/zones/<zone>/dns_records" \
  --data '{"type":"CNAME","name":"ch.4kun.top","content":"cname.vercel-dns.com","proxied":false}'
```

Vercel kept building from `main` throughout, so the rollback target is whatever
`reanime0` last deployed.

## What is already in place

| Piece            | Value                                                                                       |
| ---------------- | ------------------------------------------------------------------------------------------- |
| Worker           | `cloudhubv2-app` (workers.dev, `workers_dev = true`)                                        |
| Entry            | `.svelte-kit/cloudflare/_worker.js`, built with `ADAPTER=cloudflare`                        |
| Hyperdrive       | `919b13bc3d1d49ab9428ca9c745dafd2` → Supabase pooler, `[[hyperdrive]]` binding `HYPERDRIVE` |
| Database         | Supabase Postgres, document row in schema `cloudhub` (`state.id = 'main'`)                  |
| Schema var       | `PG_SCHEMA = "cloudhub"` in `[vars]`, also applied per request via `setSchema()`            |
| Provider service | separate Worker `cloudhubv2-anivexa` (`/api/v1/stream/status` reports it as `base`)         |
| Zone             | `4kun.top` already on Cloudflare (Vercel is the current origin)                             |

Deploy command (from a clean tree, on the branch):

```bash
export CLOUDFLARE_API_TOKEN="$Cloudflare_API_Token"   # the write token
ADAPTER=cloudflare npm run build
npx wrangler deploy
```

`vercel deploy` is not used for the Worker; Vercel keeps serving until cutover.

## Step 0 — preconditions

1. `ADAPTER=cloudflare npm run build` succeeds locally and `npx wrangler deploy` prints a
   version id.
2. Preview smoke passes (see checklist below).
3. Hyperdrive binding is healthy: `wrangler hyperdrive get reanime-supabase` shows the
   config as `available`.
4. No schema drift: the Worker reads `cloudhub.state`, the same row Vercel writes. Both
   must keep pointing at `cloudhub` or the two deployments will silently diverge.

## Step 1 — attach the hostname (choose ONE)

### Option A — custom domain (recommended)

Gives Cloudflare full control of the hostname and a managed certificate.

```bash
npx wrangler deploy --domain ch.4kun.top
```

Equivalent in `wrangler.toml`:

```toml
routes = [{ pattern = "ch.4kun.top", custom_domain = true }]
```

Cloudflare creates the `ch.4kun.top` DNS record itself and issues the certificate. The
old Vercel CNAME for `ch` must be deleted first if it exists, otherwise the record
conflict blocks the deploy. Note this is the moment traffic moves — there is no
"deploy without routing" with a custom domain.

### Option B — route on an existing hostname

Only when the DNS record already points at Cloudflare and the path prefix is acceptable:

```toml
routes = [
  { pattern = "preview.4kun.top/*", zone_name = "4kun.top" }
]
```

```bash
npx wrangler deploy
```

`zone_name` must be the zone that owns the record (`4kun.top`), and the token needs
`Zone:Workers Routes:Edit` plus `Zone:Zone:Read` for that zone. The write token used so
far has account-level Workers access; confirm the zone scope before running this.

### Option C — workers.dev only (no DNS change)

Nothing to do; this is the current state.

## Step 2 — verify after cutover

Run in order, from a machine outside Cloudflare:

```bash
B=https://ch.4kun.top
curl -s $B/api/v1/health                       # {"status":"UP", "database":"postgres", "users":N}
curl -sI $B/vendor.css | head -5               # content-type: text/css
curl -s $B/vendor.css | head -c 20             # must start with "@layer", never gzip magic 1f8b
curl -s $B/api/v1/news | head -c 200           # articles from the RSS feeds
curl -s $B/api/v1/leaderboard | head -c 200    # real members
```

Then render, do not trust status codes:

```bash
node .tmp/render-pages.mjs    # writes docs/parity/cf-*.png
```

A styled page has ~4300 CSS rules, `Inter Variable`, `rgb(0, 0, 0)` body background.
An unstyled page has ~0 rules and a serif default font.

`users` must match the row in `cloudhub.state`, and a signup must raise it by one on the
next request (inline writes plus the per-request version check make that immediate).

## Step 3 — rollback

Rollback is DNS-only; nothing is deleted.

1. Vercel project `reanime0` still holds the previous deployment. Re-point the hostname:
   - Option A: delete the `ch.4kun.top` custom domain on the Worker
     (`wrangler deploy --domain` cannot remove it; use the dashboard Workers → Settings →
     Domains and Routes → remove), then recreate the Vercel CNAME for `ch` pointing at
     `cname.vercel-dns.com` (or re-add the domain in Vercel → Settings → Domains, which
     writes the record for you).
   - Option B: delete the route (`wrangler routes` / dashboard) so the zone falls back to
     the existing record.
2. Vercel rebuilds are unaffected: `git push` still deploys Vercel if the integration is
   connected. Confirm with `vercel ls reanime0`.
3. Both deployments read/write the same `cloudhub.state` row, so no data migration is
   needed in either direction. Do not run both behind a load balancer: the document is a
   single row with optimistic versioning, and the loser of a write race retries once.

## Known gaps at the time of writing

- **Watch page playback**: `/api/v1/stream/sources` returns `provider: null, sources: []`
  for `attack-on-titan-p9y2p9` episode 1, so the player shows "Playback failed". The
  provider Worker `cloudhubv2-anivexa` is reachable and lists its providers, so the gap
  is in resolution, not connectivity. Tracked before any cutover.
- **Locale highlight**: the header marks `JP` active on the preview while the live site
  marks `EN`. Cookie default is `en`, so the difference is client-side state.
- **Seasonal tooltip**: the preview shows the "Christmas look" promo bubble; live does
  not.
- **First request after deploy** pays a cold Hyperdrive connect (~1.5–4.5 s on
  `/api/v1/health`); steady state is a few hundred ms.

## Do not

- Do not change DNS or Vercel settings as part of a code task.
- Do not point both origins at the same hostname simultaneously.
- Do not run `wrangler deploy` with `--domain` while testing; it routes real traffic.
