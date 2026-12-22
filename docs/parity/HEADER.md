
## Title-language toggle (`EN / JP`), verified against the reference

The control is one button, not two:

```html
<button type="button" class="title-lang mr-1" aria-pressed="false"
        aria-label="EN JP: anime titles in English. Switch to Japanese (romaji)"
        title="Titles: English">
  <span class="title-lang-thumb" aria-hidden="true"></span>
  <span class="title-lang-opt on">EN</span>
  <span class="title-lang-opt">JP</span>
</button>
```

63 × 24 at (1218, 28) on a 1440 viewport. Pressing it flips `aria-pressed` to
`true`, moves the `on` class to `JP`, adds `is-jp` to the thumb (which slides on
`transform .25s cubic-bezier(.2,.8,.2,1)`), and swaps the title to
"Titles: Japanese (romaji)". The inactive label is `#9ca3af`, hovering the control
lifts it to `#d1d5db`, the active label is white.

It is a *title* preference, not a UI locale: `APP_LOCALE` stays `en` and nothing
navigates. The choice is stored in `localStorage` under
`project_r_romaji_titles` = `"1"`.

Ours matches element for element, class for class and behaviour for behaviour:
same markup, same `aria-pressed`/`title` swaps, same storage key and value, and the
same romaji strings after toggling on `/schedule`
(`Kyouran Reijou Nia Liston`, `Shiotaiou no Satou-san ga Ore ni dake Am…`,
`Battle Spirits [Re] Zekkai no Kuu…`, `Choujun! Choujou Senpai`,
`Gensou Suikoden`, `Tsuihou Sareta Cheat Fuyo Majutsushi wa…`). No change needed.

## The header never hides on scroll

`<header class="hdr fixed top-0 right-0 left-0 z-[10000] border-b with-rail">`
measures 1430 × 81 at (0, 0) at scroll 0, 600 and 1200 with `transform: none` and
`opacity: 1` throughout; the left rail (`aside.sb`) starts underneath it at
(0, 81) and is 64 px wide. `with-rail` replaces the plain bottom border with
`border-image: linear-gradient(to right, transparent var(--hdr-rail), var(--hdr-line) var(--hdr-rail)) 1`,
and `--hdr-line` fades with scroll depth (`rgba(255,255,255,0.05 × depth)`).

Ours renders the same box at the same coordinates with the same rail offset. The
only motion in the header is the hamburger slot, which collapses
(`.hdr-menu-slot.is-away` → width 0, button `translate(-14px) scale(.6)`) once the
rail is visible, because the hamburger is only needed when it is not.

One difference surfaced while probing, and it is not in the header: our schedule
cards read "No description available" where the reference prints the synopsis.
Tracked separately as a data gap.
