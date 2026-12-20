# Caching: why documents are never stored

Written after the "everything looks broken" report. This is the whole picture of
what caches what on `ch.4kun.top`, what went wrong, and how to check it.

## The four caches

| Layer | What it holds | Set by |
|---|---|---|
| Browser | HTML, assets | `Cache-Control` from the origin |
| Cloudflare edge (zone) | HTML, assets | `Cache Rules` + `s-maxage` / `CDN-Cache-Control` |
| Worker `caches.default` | any response the adapter considers cacheable | `@sveltejs/adapter-cloudflare`'s worktop cache |
| App JSON cache | feed/home/schedule JSON | `src/lib/server/db.ts`, `anivexa.ts`, `skip-times.ts` |

The last one is deliberate and safe: it stores data keyed by URL with short
TTLs, never documents.

## What broke

`src/hooks.server.ts` used to do this for a cookie-less `200` document:

```
cache-control: public, max-age=0, s-maxage=60, stale-while-revalidate=300
```

Two things followed from it.

1. `adapter-cloudflare` stores a response in `caches.default` unless its
   `Cache-Control` contains `private`, `no-cache` or `no-store` (see the
   `cacheable()` predicate in the generated `_worker.js`). `s-maxage=60` made
   every anonymous page a cache entry, with five minutes of
   `stale-while-revalidate` on top.
2. The zone cached the same response and rewrote the browser TTL to
   `max-age=14400` — Cloudflare's *Browser Cache TTL* setting overrides
   `max-age` on cached responses. That is the header seen on `/home` with
   `cf-cache-status: HIT`.

So a browser could hold a document for four hours. Deploys rename every chunk
under `/_app/immutable/`, so the stale document asked for files that no longer
existed, or hydrated new JS against old markup: missing elements, duplicated
islands, no interactivity.

## The fix

Every document — any status, with or without cookies — now leaves with:

```
cache-control: no-cache, must-revalidate
cdn-cache-control: no-store
cloudflare-cdn-cache-control: no-store
```

`Cloudflare-CDN-Cache-Control` is read before `Cache-Control`, so the edge does
not store the page whatever the zone rules say, and `no-cache` keeps it out of
the adapter's `caches.default` too. The browser may keep the HTML but must
revalidate, which costs a `304` when nothing changed.

Hashed assets are untouched and still cached for a year. The adapter generates
`_headers` with:

```
/_app/*
  Cache-Control: no-cache
/_app/immutable/*
  Cache-Control: public, immutable, max-age=31536000
```

so a deploy replaces exactly the files whose names changed.

Implementation: `src/lib/server/cache-headers.ts` (`isDocument`,
`applyDocumentCacheHeaders`), called from `handle` in `src/hooks.server.ts`.
Tests: `tests/cache-headers.test.ts`.

## Verify

Local (node adapter):

```
ADAPTER=node npx vite build && PORT=12003 node server.js &
node scripts/audit-cache.mjs
```

Expected:

```
PASS  /home                    200  no-cache, must-revalidate  edge=no-store
PASS  asset /_app/immutable/assets/0.XXXX.css  public,max-age=31536000,immutable
all documents revalidate; hashed assets are immutable
```

Production:

```
AUDIT_BASE=https://ch.4kun.top node scripts/audit-cache.mjs
curl -sI https://ch.4kun.top/home | grep -iE 'cache-control|cf-cache-status|cloudflare-cdn'
```

The document must come back `cf-cache-status: DYNAMIC` (or `BYPASS`). A `HIT`
means something upstream of the Worker is still caching HTML — see below.

## If production still returns HIT

The app no longer asks for it, so the remaining causes are zone settings. In
order of likelihood:

1. **Browser Cache TTL** (Caching → Configuration) set to *4 hours*. Set it to
   *Respect Existing Headers*. This is what rewrote `max-age` to `14400`.
2. **A Cache Rule with "Cache eligibility: Eligible for cache"** covering HTML.
   Exclude documents, or let the origin headers win. A rule that caches
   `text/html` will override `no-store` unless the rule itself bypasses.
3. **Stale entries from before the fix.** Purge Everything once; entries under
   the old `s-maxage` live at most 5 minutes, but the zone copy can live
   longer.

The Worker's own cache needs no purge: `no-cache` responses are not stored, and
old entries expire within the `s-maxage`/`stale-while-revalidate` window.

## Deploy ordering

Deploys stream, so two Workers can serve traffic at once. That is safe with
this policy: an old Worker serves old HTML that references old chunks, and those
chunks are still in `ASSETS` because `_app/immutable` is content-addressed. What
was *not* safe was a browser holding a document across the switch.
