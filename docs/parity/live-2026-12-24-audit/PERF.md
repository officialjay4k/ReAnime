# Profile performance + query audit (live ch.4kun.top, commit f44eb3f)

Measured with Playwright against `https://ch.4kun.top/@ItzJay.dev` (1440x900).

| Check | Result |
| --- | --- |
| DOMContentLoaded | 1,923 ms |
| network idle (all eager images) | 4,201 ms |
| **profile data requests after SSR** | **0** (profile + xp + stats + all 253 watchlist rows are in the SSR payload) |
| other data requests on load | 3 (global chat, radio, Cloudflare RUM — site chrome, not profile) |
| watchlist cards rendered | 256 (253 titles + 3) |
| cards after scroll down/up | 256 (no unmount) |
| images | 253 / 263 complete eagerly (10 external covers failed to fetch) |
| **network on category switch** | **0** |
| **network on scroll** | **0** |
| **network on hover** | **0** (preload-data is `tap`, not `hover`) |
| in-page filter cost (attribute + reflow) | completed 18 ms, watching 36 ms, planning 62 ms, paused 8.6 ms, dropped 10.3 ms, **All restore 201 ms** |

How it is built:
- `src/routes/user/[username]/+page.server.ts` and `src/routes/@[username]/+page.server.ts`
  dispatch the four reads in-process (`apiJson` → `dispatch`, no subrequest) and
  return the whole watchlist (500-row cap) plus counts in the SSR payload.
- The grid renders every card once; the tab writes one `data-tab` attribute on
  the grid and CSS hides non-matching cards (`[data-status]`), so a switch makes
  no request and creates/removes no DOM node. Cards never unmount on scroll.
- AnimeCard covers and the profile favorites use `loading="eager"`.

Honest gaps:
- The "All" restore re-lays-out 253 eager image cards (≈200 ms); category
  switches are 9–62 ms. Both make zero requests and keep every node mounted.
- 10 of 263 eager images did not complete (external cover hosts).
- `fx_seraph` / `fx_fallen` still have no `/profile-effects/*.webp` still. The
  original v1 art is code (`cloudhub-opentesting/src/lib/pfx/seraph.ts`,
  `fallen.ts`, rendered by `Pfx.tsx`), not an image; it needs a React→Svelte
  port. The invented glow fallback was removed (owner: never recreate).
