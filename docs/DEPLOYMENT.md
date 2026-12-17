# Deployment — CloudHub on ch.4kun.top

Live: <https://ch.4kun.top> (Vercel, project `4kun/cloudhub`, unlisted: `noindex`
meta plus a disallow-all `robots.txt`).

## Topology

| Layer | What runs |
|-------|-----------|
| App | SvelteKit 2 / Svelte 5 with `@sveltejs/adapter-vercel`, functions in `iad1` |
| Store | Supabase Postgres, one JSON document per state row in `cloudhub.state`, read/written by `src/lib/server/pg.ts` |
| Catalog | AniList GraphQL (public), Jikan as fallback, snapshot in `data/` for cold starts |
| Mail | Resend, sender `CloudHub <noreply@ch.4kun.top>` |
| Errors | Sentry (`SENTRY_DSN`) |
| Analytics | Cloudflare Web Analytics beacon in `src/app.html` |
| DNS | Cloudflare zone `4kun.top`, records DNS-only (grey cloud) |

## Environment

Set in Vercel → Project → Settings → Environment Variables (Production):

| Variable | Purpose |
|----------|---------|
| `DATABASE_URL` | Supabase pooler connection string (`sslmode=require`) |
| `SIGNUP_CODE` | invite code required at signup |
| `PUBLIC_SITE_URL` | `https://ch.4kun.top`, used in mail links |
| `RESEND_API_KEY`, `MAIL_FROM` | transactional mail |
| `SENTRY_DSN` | error reporting |
| `STREAM_HLS_URL` | HLS manifest for the watch page (optional) |
| `STREAM_EMBED_TEMPLATE`, `STREAM_EMBED_LABEL` | optional embed provider, placeholders `{id} {mal} {title} {episode} {lang}` |

`pg` needs `sslmode` stripped from the URL before connecting: the pooler's
certificate chain is not in the default trust store, so `pg.ts` removes the
parameter and sets `ssl: { rejectUnauthorized: false }` explicitly.

## Deploy

```
git push origin main      # Vercel builds on push
```

Build locally to check: `npm run build` (Vercel adapter) or
`ADAPTER=node npm run build` (node server for `docker-compose.yml`).

## Verify

```
curl -s https://ch.4kun.top/api/v1/health
# {"ok":true,"database":"postgres","latency_ms":14,"uptime_s":4,"users":25}
```

`ok` is false when the store cannot be read. The endpoint also reports
`latency_ms`, `uptime_s` and the user count.

## Accounts

- Admin: `admin` / `admin@ch.4kun.top`. Password was printed once by
  `scripts/create-admin.mjs` and is not stored in the repo.
- Signup requires `SIGNUP_CODE` and a delivered confirmation email; a mail
  outage returns 502 rather than activating the account.

## Operational notes

- State is a single JSON document; every write merges into the freshest copy
  (`refreshStore()`), which keeps concurrent serverless instances consistent.
- Fixture accounts carry `seed: true` and are excluded from rankings, presence
  and login.
- `MAIL_DISABLED=1` (local/tests) skips mail and confirms signups immediately.
