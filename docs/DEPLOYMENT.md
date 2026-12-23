# Deployment — Re:ANIME clone on ch.4kun.top

Live: <https://ch.4kun.top>. **Cloudflare serves it, not Vercel.** The name
resolves to Cloudflare's anycast addresses (`104.21.x`, `172.67.x`) and the
Worker `cloudhubv2-app` (`workers/entry.js`, `wrangler.toml`) runs the
`adapter-cloudflare` build of this app. Vercel still builds every push and still
holds `ch.4kun.top` as a project domain (`reanime0`,
`prj_uqV4Oe4Of47gG4vKKQVSnuM7S479`, `team_v8U6h0qENZYX1eR0yQnDrNb8`), but DNS
never reaches it, so **a Vercel deployment changing nothing about the live site
is expected**: on 2026-12-23 a Vercel build of `e6310a0` was READY while
`ch.4kun.top` kept serving `3c2bec7` — the Worker's compiled snapshot — until
`npm run deploy` shipped it.

Read `GET /api/v1/health` → `build.commit` to learn what the Worker runs, and
`scripts/verify-deploy.mjs` (run at the end of `npm run deploy`) to prove the
bundle and every immutable file it names came from this checkout.

## Topology

| Layer       | What runs                                                                                                                                                                                                |
| ----------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| App         | SvelteKit 2 / Svelte 5, `@sveltejs/adapter-vercel`, runtime `nodejs22.x`                                                                                                                                 |
| Catalog     | `data/` snapshots (26 MB) shipped inside the function bundle via `includeFiles: ['data/**']`; AniList GraphQL fills gaps at request time and caches into `data/runtime/`                                 |
| Store       | `src/lib/server/db.ts` — a JSON document persisted to `process.cwd()` locally and to `/tmp` when `process.env.VERCEL` is set; `src/lib/server/pg.ts` switches to Postgres when `DATABASE_URL` is present |
| State probe | `GET /api/v1/health` reports `{"status":"UP","ok":true,"database":"postgres"                                                                                                                             | "json","latency_ms":n,"uptime_s":n,"users":n}` |

The store path matters on Vercel: `/tmp` is writable but per-instance and
ephemeral, so accounts, comments and parties written there survive only as long
as the function instance does. Production sets `DATABASE_URL`, which is why the
live health probe answers `database: "postgres"` while a local dev server answers
`"json"`.

## Build

```
npm run build                # adapter-vercel (default)
ADAPTER=node npm run build   # standalone server in build/ for `node build`
```

`npm run build` is the same command Vercel runs; it compiles the Svelte
components and emits `.svelte-kit/output` plus `.vercel/output`.

## Deploy

```
npm run deploy           # build:cf + wrangler deploy + verify-deploy
```

That is the only path that changes what a visitor receives. It needs
`CLOUDFLARE_API_TOKEN` (Workers Scripts: Edit) and
`CLOUDFLARE_ACCOUNT_ID=4ab0504b25174d8116bfb9d014b580d8`; `scripts/deploy.mjs`
accepts the credential under either name.

```
vercel --prod            # requires `vercel login` or VERCEL_TOKEN
git push origin main     # Vercel builds it; ch.4kun.top does not change
```

Pushes usually do not deploy this project. `GET
/repos/officialjay4k/ReAnime/deployments` returns `[]`, yet production has run
`build.commit f073f1e` since 00:02 on 2026-12-23 although no CLI deploy of that
commit succeeded — so something outside the documented path ships `main`.
Docs-only commits after it (`29ada74`, `c4d6f37`) left the running commit
unchanged, so a change is not live until `GET /api/v1/health` reports its SHA;
check that endpoint rather than assuming a push shipped.
Deploys are issued from the CLI with a project-scoped token:

```
npx vercel@latest deploy --prod --yes --token "$VERCEL_TOKEN" \
  --scope team_v8U6h0qENZYX1eR0yQnDrNb8
```

That token cannot read the account (`vercel whoami` answers "This token can't
read your account"), but it can create and alias production deployments. The
2026-12-18 deploy produced `reanime0-8a0r4q7kz-realtos-projects-5a8e21c2` (build
`8rxuufWKS49NW3zqDVXvmExEJKTT`) and aliased `https://ch.4kun.top` to it in 1m.

## Verify after a deploy

```
curl -s https://ch.4kun.top/api/v1/health
curl -s -o /dev/null -w "%{http_code}\n" https://ch.4kun.top/anime/1030
curl -s -o /dev/null -w "%{http_code} %{redirect_url}\n" https://ch.4kun.top/profile/preferences
curl -s https://ch.4kun.top/watch/attack-on-titan-p9y2p9 | grep -o 'Switch to grid view'  # row default
curl -s https://ch.4kun.top/_app/immutable/nodes/18.*.js | grep -c 'No articles in'          # news empty state
```

`/anime/1030` must answer `200` with _Pom Poko_, `/profile/preferences` must
answer `307` to `/?auth=login&next=…`, and `route-progress` must appear in the
home HTML. Those three together prove the deployed bundle contains the AniList
resolver, the settings gate and the navigation bar.

## Local

```
npm run dev                  # http://localhost:12000
ADAPTER=node npm run build && npm start
```

## Deploy limit

The team is on the free plan, which allows 100 deployments a day; past that the
CLI answers `api-deployments-free-per-day` and the previous production
deployment keeps serving. Plan for one deploy per batch of changes, and use
`vercel redeploy` only when a build itself needs retrying.
