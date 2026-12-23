# ug000024 — the name, its tier and its motion

The reference ships one Svelte chunk that draws every member name and one
stylesheet that paints it. Both were read out of the reference's own bundles
(`/tmp/refjs`), so everything below is copied behaviour, not an impression.

```
node scripts/audit-nameplate-ug24.mjs <baseUrl> [<identifier> <password>]
```

The community feed is public, so the probe runs with or without an account. It
looks at 1440×1000 and 390×844 and picks a page that actually shows a plate at
that width (thread header, then leaderboard, then the feed — the feed hides its
byline on phones).

## The two halves of the "green dot"

1. **The colour.** The plate paints `.rn-t` with `-webkit-text-fill-color:
transparent` over `background-color: var(--rn-color)`, so the name is literally
   the tier colour clipped to the glyphs. A Basic member's `--rn-color` is
   `#a3e635`, which is the green that reads as a dot on a dark feed.
2. **The band.** `rn rn-<tier>` (or `rn rn-th rn-th-<plate>` for cosmetics) is what
   selects the shine: `plain` = 1 wave, `molten` = 2, `drift` = 3, `eternal` = 0.
   The reference never emits a bare `rn-th` without a theme, and neither do we now.

The catalog of 25 plates (`id`, `name`, `color`, `band`, `fx`) lives in
`src/lib/nameplates.ts` and is a verbatim copy of the reference's table.

## The motion guards

The reference chunk does two things that a naive implementation misses, and both
were the actual cause of flicker:

- **`rn-on`** is added only while the plate is near the viewport
  (`IntersectionObserver`, `rootMargin: 120px`). Off-screen names get no running
  layer at all.
- **Start times are quantised to a 25 ms grid.** Every animation is restarted
  against `Math.round(start / 25) * 25`, so a re-render cannot put two waves of the
  same name out of phase — the reason a name could blink when a store update
  re-rendered the row around it.

The phase itself is `hash * 31` over the name, `% 160 * 25` ms, `0` for eternal.
The server hands the same number out as `rn_delay` (`plateDelay()` in
`src/lib/server/db.ts`), so first paint and client hydration agree.

## What the browser run caught that the unit tests did not

The feed drew names in the right colour but completely unstyled — no shine, no
mask, no ellipsis. The vendored stylesheet was imported by the shop page only, so
every other page laid the plate out as plain inline text. Unit tests passed
because they assert on the class strings, which were correct. The component now
imports `$lib/vendor/ranked-name.css` itself, so any page that draws a name gets
the rules.

## Result

38/38 on the worker (`https://ch.4kun.top`, build `d373019`) and the same probe passes locally.
Screenshots: `ug24-name-desktop.png`, `ug24-name-mobile.png`,
`ug24-feed-desktop.png`, `ug24-feed-mobile.png`.

| Check                                               | Evidence                                                                                               |
| --------------------------------------------------- | ------------------------------------------------------------------------------------------------------ |
| plate names its tier or theme, never a bare `rn-th` | `rn rn-basic rn-on`                                                                                    |
| switched on once on screen                          | `rn-on` true after scroll-into-view                                                                    |
| name drawn in the tier colour                       | `color=rgb(163, 230, 53)`, token `#a3e635`                                                             |
| text carries its own name for the mask              | `data-name="owner"`                                                                                    |
| wave count follows the band                         | `rn-basic:1`                                                                                           |
| phases on the 25 ms grid                            | `-2875ms` (115 × 25)                                                                                   |
| the same name always gets the same phase            | `J5rdyn:-2050ms` on both of its plates                                                                 |
| shine keeps advancing, never restarts               | `advanced=650,650,650ms` over a 650 ms window                                                          |
| animations start on the grid                        | start times `3150 3150 3150`                                                                           |
| out of view stops animating                         | `on true->false->true` with the plate moved off screen                                                 |
| separate authors carry separate phases              | `J5rdyn:-2050 owner:-2875 demofah2:-1800 qa_audit_r8y9ct:-2650 qamxz9tfcq:-2250` (all 25 ms multiples) |
| the shop previews the member's own name             | `demofah2 → "demofah2"`                                                                                |
| the preview's stage is sized to that name           | `--len: 8` for an 8-character name (`--len: 6` for `J5rdyn` in the reference capture)                  |
| the preview's phase is that name's phase            | `-1800ms`, the same phase the feed gives `demofah2`                                                    |
| the theme supplies the preview's speed              | `--rn-speed: 9s`, `--rn-glow: 18%` for carbon                                                          |

## Known differences

- The reference's own plates use the scoped stylesheet (`.c-xiyvjy`); we vendor the
  de-scoped copy, so selectors are identical but the scope class is not emitted.
  Pixels and timings are the same.
- The `--rn-speed`/`--rn-glow` variables are supplied by the plate theme blocks, so
  a cosmetic plate still overrides the tier defaults exactly as the reference does.
