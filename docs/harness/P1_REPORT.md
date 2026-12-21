# P1 extraction queue

Each item: what the reference does, measured from the live site on 2026-12-16,
and what changed here. Raw measurements live in `docs/reanime-notes/p1/`.

## 6. Header — language switch, JP fallback, scroll fade

**Reference.** The switch is one `<button class="title-lang" aria-pressed>` with a
`.title-lang-thumb` behind two `.title-lang-opt` spans. The thumb is
`position: absolute; left: 2px; width: calc(50% - 2px)` and moves with
`.title-lang-thumb.is-jp { transform: translate(100%) }` over
`transform .25s cubic-bezier(.2,.8,.2,1)`. The active label is `#fff`, the other
`#9ca3af` (`#d1d5db` on hover).

The bar does not flip a switch on scroll — it ramps. With `p = min(1, scrollY / 150)`,
sampled at y = 1, 8, 20, 60, 200:

| scrollY | black layer | side gradients | `--hdr-line` |
| --- | --- | --- | --- |
| 0 | 0 | 1 | `rgba(255,255,255,0)` |
| 20 | 0.1333 | 0.8667 | alpha 0.00667 |
| 60 | 0.4 | 0.6 | alpha 0.02 |
| 150 | 1 | 0 | alpha 0.05 |

All three are inline styles with `transition-duration: 0s`, so the ramp is the
only animation.

**This build.** `depth` replaces the old boolean, and the three styles read
`depth`, `1 - depth` and `0.05 * depth`; the thumb gets `class:is-jp`. Verified in
the browser: 0 → 0.1333 → 0.4 → 1 and `matrix(1,0,0,1,29.6,0)` after the click.

**JP "Untitled".** `titleOf()` returned `title.romaji` with no fallback, so any
title without a romaji rendered "Untitled". Both modes now walk one chain —
`romaji, user_preferred, english, native` for JP and
`english, user_preferred, romaji, native` for EN — and only fall back to the
placeholder if every field is empty.
