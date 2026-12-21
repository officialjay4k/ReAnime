# Lighthouse, local production build (adapter-node, mobile, simulated throttling)

Run against `node server.js` serving a real `vite build`, not the dev server: the dev
server ships unminified modules and inflates every number. Assets are compressed by
`server.js` the way Cloudflare compresses them in production.

| route | perf | a11y | best practices | SEO | FCP ms | LCP ms | TBT ms | CLS |
|---|---|---|---|---|---|---|---|---|
| `home` | 47 | 100 | 100 | 66 | 15202 | 29207 | 341 | 0 |
| `home` | 0 | 0 | 0 | 0 |  |  |  |  |
| `search/q/naruto` | 59 | 100 | 100 | 66 | 6831 | 8706 | 25 | 0 |
| `watch/naruto-bjfend` | 53 | 100 | 96 | 66 | 7807 | 20637 | 248 | 0 |
| `home` | 0 | 0 | None | 0 |  |  |  |  |
| `search/q/naruto` | 81 | 100 | None | 66 | 2259 | 3609 | 311 | 0 |
| `watch/naruto-bjfend` | 56 | 100 | None | 66 | 2937 | 6933 | 542 | 0 |
| `search/q/naruto` | 80 | 100 | 100 | 100 | 2334 | 3759 | 301 | 0 |
| `watch/naruto-bjfend` | 56 | 100 | 96 | 100 | 2867 | 9158 | 567 | 0 |
| `search/q/naruto` | 41 | 100 | 100 | 58 | 8888 | 10828 | 637 | 0 |
| `watch/naruto-bjfend` | 28 | 98 | 96 | 66 | 8821 | 59681 | 2377 | 0 |

## What the remaining performance gap is

The reference home document ships 604 kB of CSS across 14 files (94 kB on the wire); ours
ships the extracted stylesheet as one 947 kB file (150 kB brotli). Both serve AniList cover
variants unchanged (`cover/medium`, 230 px wide), which is why `uses-responsive-images` and
`image-delivery-insight` still fire on both sites: no smaller variant exists on that CDN.
What is left is simulated-throttling time spent downloading 2-6 MB of third-party cover art.

