# Provider egress: what blocks what, and how the exit is wired

The provider API runs on Render (region `us-east`, requests to Cloudflare land in
colo `IAD`). Seven provider sites answer that address with a Cloudflare challenge,
and one provider's embed host does the same. This file records the measurements,
the machinery that handles it, and the one setting that is still missing.

## Measured state

`GET /egress` probes every provider host plus the two metadata sources:

| provider | host reachable | episode lookup | streams |
| --- | --- | --- | --- |
| anihq | 200 | ok (25 sub + 25 dub) | 2 |
| anikoto | 200 | ok | 8 |
| animegg | 200 | ok | 2 |
| anipm | 403 challenge on `/`, API fine | ok | 2 |
| animeheaven | 200 | ok (25 sub) | 5 |
| mmani | 200 | ok (25 sub) | 1 |
| reanime | 200 | ok | 0 — `flixcloud.cc` embed answers 403 |
| animenosub | 403 challenge | match not found | 0 |
| anizone | 403 challenge | match not confident | 0 |
| pahenime | `/` 200, `POST /api/catalog/find` 403 | 403 | 0 |
| animesalt | 403 challenge | map not confident | 0 |
| kaa | 403 challenge | no search results | 0 |
| animedunya | 403 | 0 episodes | 0 |
| animeonsen | 403 challenge | match not confident | 0 |

The "match not found / not confident / no search results" wording is the provider
reporting an empty search: the search request came back as a challenge page, not
as JSON. The failure is egress, not matching.

## Why the free relay is not enough

`workers/relay` is a Worker that fetches a URL on the API's behalf, restricted to
the provider hosts. Requests to it from this machine are served and the site
answers 200. Requests to it from Render are answered by the same Worker in colo
`IAD`, and the site answers 403 "Just a moment" — measured with
`wrangler tail` and `/exit-probe`, not inferred:

```
{"colo":"IAD","target":"https://animenosub.to/","status":403,
 "preview":"<!DOCTYPE html><html lang=\"en-US\"><head><title>Just a moment...</title>"}
```

Smart Placement does not change the address the site sees. The same Worker called
from colo `CMH` gets 200 for the same URL, so the decision is made on the egress
address, not on the request.

## What the adapter does

`core/scraper-api.js` wraps `fetch` once at boot. A response with a blocked status
(401/403/407/429/5xx) is retried through the configured exit; a 200 that carries a
challenge page is retried too. Stream bodies are buffered so a POST can be replayed.
The exit's own host, Upstash and localhost are never relayed.

Configuration:

| variable | meaning |
| --- | --- |
| `SCRAPER_PROVIDER` | `relay`, `scrapingbee`, `zenrows`, `scraperapi`, `brightdata` |
| `SCRAPER_API_KEY` | vendor key; unused by `relay` |
| `SCRAPER_BASE_URL` | relay URL, or a vendor override |
| `SCRAPER_HOSTS` | comma list of hosts to send through the exit on the first try |
| `SCRAPER_PREMIUM_PROXY` | `false` to disable residential exit on ScrapingBee |
| `SCRAPER_RENDER_JS` | `false` to skip JS rendering on ScrapingBee |
| `PROXY_URL` | a plain SOCKS/HTTP proxy; covers AniList and every provider at once |

Current Render settings: `SCRAPER_PROVIDER=relay`,
`SCRAPER_BASE_URL=https://anivexa-relay.REDACTED_EMAIL.workers.dev`.

## What is missing

A residential exit. The seven blocked hosts (plus `flixcloud.cc`) refuse every
datacenter address they are given, so the exit has to be one that resolves the
challenge:

```
SCRAPER_PROVIDER=scrapingbee
SCRAPER_API_KEY=<key>
SCRAPER_HOSTS=animenosub.to,anizone.to,pahenime.com,animesalt.cx,kaa.al,anime-dunya.com,animeonsen.xyz,flixcloud.cc
```

Any of ScrapingBee, ZenRows, ScraperAPI or Bright Data Web Unlocker works; the
adapter speaks all four. Once the key is set, `/diagnose/<provider>/16498` and
`/egress` show the change without touching provider code.

## Verifying

```
curl https://anivexa-api-v8f4.onrender.com/egress
curl https://anivexa-api-v8f4.onrender.com/exit-probe?url=https%3A%2F%2Fkaa.al%2F
curl https://anivexa-api-v8f4.onrender.com/diagnose/kaa/16498
curl https://anivexa-api-v8f4.onrender.com/watch/kaa/16498/sub/kaa-1
```

`/egress` reports the exit in use, one row per host, and the AniList/Jikan status.
`/exit-probe` compares a direct fetch with the same fetch through the exit and
prints the exit's own status header. `/diagnose` runs one provider's episode
lookup and reports the episode counts or the error it raised.
