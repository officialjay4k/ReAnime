# Two open items, checked instead of assumed (ug000028)

PROGRESS carried "public profile surface" and "Random" as open since 2026-12-21
without saying what was missing. Both were probed on `4564023` and both work; what
follows is the evidence, plus one doc row that had gone stale.

## `/random`

Server route plus `src/routes/random/+page.svelte`: the server picks a slug, the page
plays the vendored dice (`random.css`, `rnd-*` classes) for 1400 ms, then
`goto('/anime/<slug>', { replaceState: true })`. The timer is cleared in the
`onMount` cleanup, which is what keeps it from firing after the page is gone.

| Engine   | Result                                                                                          |
| -------- | ----------------------------------------------------------------------------------------------- |
| chromium | `/random` → `/anime/my-little-monster-2dugjp` after the roll; detail page paints 228 nodes      |
| firefox  | same redirect; the roll's `goto` survived a second navigation issued while it was still pending |
| webkit   | `/random` → `/anime/the-eminence-in-shadow-vxe4fw`; detail page paints 228 nodes                |

The firefox row is worth spelling out because it looked like a bug at first. Driving
two `page.goto()` calls back to back made the second one return no status at all and
leave the tab on `/random`; the cause is the pending client-side `goto` from the roll,
which is the same thing the reference does with its own timer. A user has to click
Random and then a second link inside the 1.4 s window to meet it, and the destination
they land on is a real anime page rather than an error. Left as is.

## `/@<user>` (public profile)

| Route       | chromium                                      | firefox   | webkit    |
| ----------- | --------------------------------------------- | --------- | --------- |
| `/@J5rdyn`  | 200, `h1` "J5rdyn", 136 main nodes            | 200, same | 200, same |
| `/@owner`   | 200, `h1` "owner", 136 main nodes             | 200, same | 200, same |
| `/u/J5rdyn` | 404 — the reference has no `/u/` alias either | —         | —         |

Rendered text on a real account: level crest, `LV 1`, handle, join date, friend count,
`0 / 2,200 XP` with the limits link, the three stat columns, six watchlist tabs with
their counts, and the real empty state ("This user has not added anything to their
watchlist."). That is the whole surface the reference draws for a fresh account; the
only rows missing are the ones that need data this account does not have.

## The stale row: profile name gradient

`docs/parity/PROFILE.md` listed "tier-trophy-silver gradient on the h1" as not wired.
It is wired. Reading the computed style of the `h1` on `/@J5rdyn`:

```
class   text-2xl font-extrabold tracking-tight drop-shadow-[…] sm:text-3xl tier-trophy-basic
color   rgba(0, 0, 0, 0)
clip    text
image   linear-gradient(90deg, rgb(63, 98, 18), rgb(132, 204, 22) 15%, …)
stroke  1px
filter  drop-shadow(rgba(132, 204, 22, 0.6) 0 0 …)
```

The tier here is `basic` because the account is level 1; the silver plate appears at
level 20 and up through `src/lib/tier.ts`. The rule itself is the vendored
`.tier-trophy-*` block, gradient-clipped text with a stroke and a glow, and the
`trophy-pan` animation for the tiers from silver upward. PROFILE.md now says so.
