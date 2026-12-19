# Cloudflare cutover runbook

Status: **executed 2026-12-19**. `ch.4kun.top` is a custom domain on the Worker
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

| Piece | Value |
| --- | --- |
| Worker | `cloudhubv2-app` (workers.dev, `workers_dev = true`) |
| Entry | `.svelte-kit/cloudflare/_worker.js`, built with `ADAPTER=cloudflare` |
| Hyperdrive | `919b13bc3d1d49ab9428ca9c745dafd2` → Supabase pooler, `[[hyperdrive]]` binding `HYPERDRIVE` |
| Database | Supabase Postgres, document row in schema `cloudhub` (`state.id = 'main'`) |
| Schema var | `PG_SCHEMA = "cloudhub"` in `[vars]`, also applied per request via `setSchema()` |
| Provider service | separate Worker `cloudhubv2-anivexa` (`/api/v1/stream/status` reports it as `base`) |
| Zone | `4kun.top` already on Cloudflare (Vercel is the current origin) |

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
