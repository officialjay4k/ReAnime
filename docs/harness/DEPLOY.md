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

## Deploy rate limit (2026-12-19) — resolved by the next window

**Outcome:** the window reopened. `ec0642a` deployed at 00:21:48Z and the live
site now answers `/api/v1/registration` with `{"mode":"open"}`, so the gate is
stored and signup works for anyone. A probe account created through the real
form came back `role: "User"` and was deleted immediately, leaving `owner:Admin`
as the only account.

Pushes after `af228e4` did **not** ship. GitHub reports the Vercel deployment
status for every commit since as:

    failure — "Deployment rate limited — retry in 24 hours."
    https://vercel.com/realtos-projects-5a8e21c2?upgradeToPro=build-rate-limit

The Hobby plan limits deployments per day and roughly twenty pushes in one
afternoon exhausted it. Nothing in the repository can work around this: the
build has to be created by Vercel. Options, in order of speed:

1. Upgrade the project to Pro (removes the build rate limit).
2. Wait for the window to reset (~24 h from 2026-12-18T19:42Z).
3. Redeploy the newest commit by hand once the window resets.

Because environment variables are baked into a deployment, this also means
`SIGNUP_CODE` could not be unset in time for the first friend. That is why the
registration gate moved into the store: the value in Postgres
(`site.registration = {mode: 'open'}`) is already correct and takes effect the
moment a build lands.

`npm run deploy:check` probes the live site for the markers that prove a build
is current; it will keep reporting the missing ones until a deployment succeeds.
