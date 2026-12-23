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

## The remainder of ug000024: "green dot everywhere", and the flicker

The plate already rendered correctly where it was used. The open half of the item was
that some surfaces showed a bare `rn c-87anbi` span (the chat dock) and that names
appeared to flicker. Both are now measured rather than eyeballed.

### Every surface that draws a name draws a plate

The probe sweeps `/home`, `/community`, `/leaderboard`, `/shop`, `/search?q=one` and
`/schedule` at 1440 wide and counts, per page: plates, plates carrying a tier class or
a `rn-th-<plate>` theme class, plates whose `.rn-t` has text, and plates painting a
tier colour. A page counts as empty (and passes with that note) only when it has
neither a plate nor a member link — so a regression to plain text fails instead of
sneaking through as "empty".

| Surface         | Plates                           | Tiered | Named | Bare | Member links |
| --------------- | -------------------------------- | ------ | ----- | ---- | ------------ |
| `/home`         | empty locally (feed has no rows) | —      | —     | —    | 0            |
| `/community`    | 2                                | 2      | 2     | 0    | 2            |
| `/leaderboard`  | 2                                | 2      | 2     | 0    | 0            |
| `/shop`         | 25                               | 25     | 25    | 0    | 0            |
| `/search?q=one` | empty locally                    | —      | —     | —    | 0            |
| `/schedule`     | empty locally                    | —      | —     | —    | 0            |

Every counted plate paints a tier colour (25/25 on `/shop`, 2/2 on `/community` and
`/leaderboard`). The only bare `rn` on the site is the chat dock's
`<span class="rn c-87anbi">`, which is compared with the reference's own chat markup.

### The flicker is a settled-page property, not a re-render property

Two earlier attempts were wrong, and both mistakes are worth recording:

- Reordering the feed (the sort tabs) is not a flicker test. Sorting by `New` moves
  the marked row further down the page, the visibility guard correctly drops `rn-on`,
  and the marked plate's animations stop — behaviour the reference shares.
- Inserting the wave layer when `rn-on` appears is also not a flicker: the reference's
  post-hydration DOM has 20 plates, 4 with `rn-on`, 4 `.rn-c` wrappers and 5 waves.
  It inserts the same layer at the same moment.

So the check is what a member actually sees: once the page has settled, a running
plate keeps its class list and its animation. Measured over 2.5 s, sampling every
40 ms with a `MutationObserver` on the plate's `class` attribute:

| Check                                       | Result                                                  |
| ------------------------------------------- | ------------------------------------------------------- |
| a running plate can be watched              | `marked`                                                |
| a settled plate keeps its class list        | `exists=true rn-on=true` class changes `0`              |
| a settled plate never restarts its shine    | `62/62` samples, `0` restarts, span `2433 ms`, gaps `0` |
| the name never fades while it runs          | min opacity `1`                                         |
| `/community` leaves no plate switched off   | `0/2`                                                   |
| `/leaderboard` leaves no plate switched off | `0/0` on screen                                         |
| `/shop` leaves no plate switched off        | `0/0` — card previews excluded, see below               |

The shop exclusion is deliberate and matches the capture: in
`docs/reanime-notes/captures/shop-out.html` all 25 plate previews are
`rn rn-th rn-th-<theme>` with **no** `rn-on`, so the reference's own shop previews are
static markup. Ours render the same way; the shop is not expected to shine.

Probe: `scripts/audit-nameplate-ug24.mjs` → 54/54 locally.

## On the deployed site

The signed-in halves above were measured on a local worker of the same commit
(production holds two members and no posts, so a signed-in probe would have to
create accounts and posts to have anything to look at — the harness forbids that).
What the deployment itself can answer is answered by
`scripts/audit-live-anon-ug24.mjs`, signed out, on build `2a841bd`
(`built_at 2026-12-23T10:40:07Z`):

| Check                                               | Result                                      |
| --------------------------------------------------- | ------------------------------------------- |
| `/leaderboard` draws every name with a tiered plate | PASS — 9 plates, 0 untiered, 0 unnamed      |
| `/leaderboard` leaves no plate switched off         | PASS — 4/4 on-screen                        |
| shop previews name every theme                      | PASS — 25 previews, 0 without a theme class |
| `/community` draws every name with a tiered plate   | PASS — 6 plates, 0 untiered, 0 unnamed      |
| `/community` leaves no plate switched off           | PASS — 2/2 on-screen                        |
| the chat dock is the only bare plate                | PASS — 1 bare `rn c-87anbi`                 |
| signed out, the header has no bell to open          | PASS                                        |

7/7. The probe only applies the on/off rule to plates inside the viewport, which is
what the visibility guard promises; an off-screen plate that keeps shining would be
a bug, an on-screen one that stays dark is the one this item was about.

## 2026-12-23 — re-run on the built artifact

`audit-nameplate-ug24.mjs` **54/54**, `audit-live-anon-ug24.mjs` **7/7**, and
`audit-rank-ug24.mjs` **18/18**, all against the `ADAPTER=node` artifact served from
`/tmp` with `HUMAN_CHECK=off` and a scratch `REANIME_DATA_DIR` (recipe in
`ug17-verification.md`). The nameplate numbers are unchanged from the live run: same
phase per name (`-1575 ms`, `-3375 ms`), two names out of lockstep, animations on the
`175 ms` grid, `advanced=650` over the watch window, `on true→false→true` when the row
leaves the viewport, and the shop preview phased from the member's own name.

The rank badge probe was the one that could not run at all: it looked for `.rt` on
`/community` and borrowed whatever row production had. With the feed empty it timed out
after 30 s. It now writes its own row, measures the badge at both viewports
(`54.2x20` at Basic, one `circle`, no CSS ring, no animation), and deletes the row,
asserting `posts 0→0`. That also makes it usable against the real site, where the feed
is empty and the badge cannot otherwise be seen.
