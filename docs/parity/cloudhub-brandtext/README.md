# CloudHub brand-text pass — evidence

Inventory: case-insensitive `re[:_ -]?anime` across the product. Replaced every
user-facing/SEO occurrence with **CloudHub** in four commits (chrome/components,
routes, server+static content, README).

## Verification

`scan.json` covers 80 page loads:
- every public route once at 1440 (normal theme);
- 8 core routes at 390 / 768 / 1440 in **both** normal and Christmas mode.

For each load it records `document.title`, `meta[name=description]`,
`og:site_name`, `og:title` and the visible body text, matched against
`/\bre[:\-]?\s?anime\b/i`.

Result: **0 brand hits, 0 non-200 responses.** (An earlier run flagged
"Share anime links" in the guidelines — a substring false positive, fixed by the
word-boundary regex.)

## Intentionally left (reported as exceptions)

| Where | What | Why |
|---|---|---|
| `src/lib/server/v1/providers/reanime.js`, `src/lib/server/reanime.ts` | provider id `reanime`, `BASE = https://reanime.to`, cache keys | upstream resolver + external service |
| `src/lib/server/streams.ts` | provider display label `'ReAnime'` | name of the external stream provider |
| `radio.ts` / `news-feed.ts` / `anivexa.ts` / `skip-times.ts` | outbound `User-Agent` product tokens | technical identifiers (ambiguous) |
| `Player.svelte`, `hooks.client.ts`, `doc-store.ts`, `upstash.ts`, `store-backup.ts` | `reanime:` storage keys / cache names | storage identifiers |
| `pg.ts`, `db.ts`, workflows, `wrangler.toml` | `REANIME_*` env vars, `reanime` schema, `reanime-media` bucket | env/schema/infra identifiers |
| README | `reanime.cz` reference link, `reanime0` Vercel project, `demo@reanime.local`, `docs/reanime-notes/` | domains / deploy + path identifiers |
| `docs/harness`, `docs/parity`, `docs/reanime-notes`, `AGENTS.md` | internal engineering notes | not user-facing product copy |

## Screenshots

Selected pages at 390/1440, normal and Christmas: landing, home, terms, support.
