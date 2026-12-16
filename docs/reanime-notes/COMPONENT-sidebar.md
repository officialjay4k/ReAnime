# Left navigation rail (`aside.sb`, extracted 2026-12-16)

Fixed 4rem rail, `top: var(--sb-top, calc(5rem + 1px))`, `bottom: 0`, `z-index: 45`,
`display: grid` only from `min-width: 1024px` (`display: none` below that),
`grid-template-rows: 1fr auto 1fr`, `justify-items: center`,
`padding: .75rem 0 calc(34px + .75rem)`, `cursor: grab`, and
`transition: transform .34s cubic-bezier(.22,.9,.25,1)`.

`.sb-bg` is the veil: `inset: 0`, `border-right: 1px solid rgba(255,255,255,.05)`,
`background: linear-gradient(to right, #000c, #000000bd 25%, #0000008f 52%, #00000047 78%, #0000)`.

Because rows are `1fr auto 1fr`, the nav column is vertically centred — measured
item offsets on `/home` are Home 208, Search 252, Random 296, Schedule 340,
Community 384, News 428, More 472 (40px items, 4px gaps).

## Items

`<a class="sb-item" aria-label="Home" data-tip="Home" aria-current="page">`
with a lucide icon at `size-[19px]` (18px inside the More panel) and a
`<span class="sb-label">` that only renders in the `.is-wide` (15rem) variant.

`.sb-item`: 2.5rem square, radius .5rem, `#8b929e`; hover `#ffffff0a` + white;
icons spring-scale to 1.12 on hover and 0.92 on press
(`cubic-bezier(.34,1.56,.64,1)`).

Tooltips come from `.sb-item[data-tip]:after` — `content: attr(data-tip)`,
`left: calc(100% + .9rem)`, 11px/600 on `#0a0a0af2` with a hairline, fading in on
hover and `:focus-visible`.

## Active marker

`<span class="sb-marker is-on" style="transform: translateY(208px)">` — a 2.5rem
square `#ffffff0f` block moved with `transition: transform .46s cubic-bezier(.34,1.3,.64,1)`,
carrying a `::before` 3px `var(--primary)` bar (`top: 25%; bottom: 25%; left: -.75rem`,
`border-radius: 0 3px 3px 0`, `box-shadow: 0 0 10px` primary 70%) plus a
`sb-bar-settle` keyframe. The Y offset is the active item's `offsetTop`; ours is
measured with a `use:` action + `ResizeObserver`.

## Order and extras

Home, Search, Random, Schedule, Community, News, then a `sb-more-toggle` chevron
(`aria-controls="sb-more"`, `aria-expanded`), then `#sb-more` (`inert` while closed,
`grid-template-rows: 0fr → 1fr` with per-item `--i` stagger) holding Watch2gether,
Leaderboard, Requests, Guides, Support. Then a `.sb-rule` hairline and a
"Hide sidebar" button. The `.sb-foot` block repeats the rule and holds Settings
(`/profile/preferences`) and Status (`https://restatus.me/`, new tab).

## Hiding and restoring

Pressing "Hide sidebar" writes `project_r_sidebar_hidden = "1"` to localStorage and
**removes the `<aside>` from the DOM**. In its place a restore tab appears:

```html
<button type="button" aria-label="Show sidebar" title="Show sidebar" class="sbt is-entering">
  <svg class="lucide-icon size-5"><path d="m9 18 6-6-6-6"/></svg>
</button>
```

`.sbt`: `position: fixed; top: 50%; left: 0; z-index: 45; width: 2.5rem; height: 5rem;
translate: 0 -50%; transform: translate(-.5rem);` — 8px of it sits off-screen so the
chevron peeks out; `border: 1px solid rgba(255,255,255,.08); border-left: 0;
border-radius: 0 .5rem .5rem 0; background: #0a0a0ae6; color: #9ca3af`.
Hover slides it flush (`transform: translate(0)`, `background: #0a0a0afa`, white icon).
`display: flex` only from 1024px up; `is-entering` runs the `sbt-in` keyframe
(`translate(-100%) → 0`). Measured box: `x:-8, y:410, 40x80` at 1440x900.

Clearing the flag deletes the key (upstream keeps no `"0"` value).

## Off by default in our build

There is no hover-expand: the rail stays 64px and relies on tooltips, exactly as
upstream. The `.is-wide` 15rem variant exists in the vendored CSS but upstream
only uses it for the settings/API-key view, which is still unverified.
