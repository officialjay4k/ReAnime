# Deploying

## How a change reaches the site

Vercel builds `main` of `officialjay4k/ReAnime` (project `reanime0`) on every
push and serves it at `https://ch.4kun.top`. There is no CI workflow in the repo
and no Vercel token in this workspace, so a push is the only deploy trigger
available from here.

`node scripts/deploy-status.mjs` (or `npm run deploy:check`) probes the live
site for a marker from each recent commit and prints which ones are missing:

```
live  admin API                        /api/v1/admin/users (401)
live  news views in the document       /api/v1/health (200)
MISS  streaming edge (/media route)    /media/__probe__ (404) — needs 572352c
MISS  /login alias                     /login (404) — needs 0948815
```

`MISS` means the live build predates that commit. The site keeps serving the
last successful build, so this is silent unless you look for it.

## Environment

| Variable | Needed | Notes |
| --- | --- | --- |
| `DATABASE_URL` | yes | Postgres. The whole document is one `jsonb` row. |
| `PG_SCHEMA` | yes | Production runs on `cloudhub` (a leftover name). `reanime` also exists in the same database and is **not** the live one. |
| `ORIGIN` | yes | `https://ch.4kun.top`, used for cookies and absolute links. |
| `PUBLIC_SITE_URL` | yes | Same value, used in mail and SEO tags. |
| `RESEND_API_KEY` + `MAIL_FROM` | no | Mail is optional. Both must be set; a key without a sender is treated as unconfigured. |
| `SIGNUP_CODE` | no | Set it to close registration. |
| `STREAM_EDGE_URL` / `STREAM_EDGE_KEY` / `STREAM_SIGNING_SECRET` | for playback | Point at the R2-backed worker in `workers/stream`. |
| `STREAM_MEDIA_DIR` | no | Lets the Node build serve `/media/<key>` from a local ladder. |

## First run on an empty store

The store ships with no accounts. The first signup becomes Admin; everyone
after that is a member. `node scripts/create-admin.mjs` (with `DATABASE_URL`,
`ADMIN_EMAIL`, `ADMIN_USERNAME`, `ADMIN_PASSWORD`) is the out-of-band path.

## When a push does not appear on the site

1. `npm run deploy:check` — confirm which commit is missing.
2. Vercel dashboard → project `reanime0` → Deployments: the newest build will be
   `Error`, `Queued`, or absent. A paused project (billing) and a failed build
   look identical from the outside.
3. Reproduce locally with the same command Vercel runs:
   `npm ci && npm run build`. If it passes here, the failure is environmental
   (build minutes, memory, or a paused project) and the dashboard has the log.
4. `Redeploy` from the dashboard after fixing, or push an empty commit.
