# Player v1 port — parity record

The watch page can render two players. `Player.svelte` is the Svelte player the
clone grew on its own; `src/lib/player-v1/` is the v1 React component vendored
verbatim (Artplayer chrome, glass controls, its own progress semantics) and
mounted as an island. `PLAYER_V1=on` picks the island, `off` keeps the Svelte
player. The live domain stays `off` until this record is green.

Everything below was measured in a real Chromium session against the dev server
with the flag on. Raw output: `docs/parity/e2e/parity-report.json`. Screenshots:
`docs/parity/e2e/player-v1-{390,768,1440,1920}.png` and
`player-v1-{390,1440}-controls.png`.

## Vendored source

| File | Lines | Origin |
|------|-------|--------|
| `VideoPlayer.tsx` | 1745 | v1 `src/components/watch/VideoPlayer.tsx` |
| `GlassSlider.tsx` | 78 | v1 `src/components/ui/GlassSlider.tsx` |
| `adapt.ts` | 49 | v2 → v1 prop adapter (stream URL, tracks, episode navigation) |
| `playerLibs.ts` | 61 | lazy `artplayer` + `hls.js` loader |
| `progress.ts` | 62 | v1 `saveProgress` semantics, ported |
| `liquid.css`, `stream-glass.css` | — | v1 glass surface and slider styling |
| `PlayerIsland.svelte` | 100 | mount point, flag gate, progress wiring |

## Layout

| Width | Island | Video box | Chrome buttons | Horizontal overflow |
|-------|--------|-----------|----------------|---------------------|
| 390 | yes | 364 × 205 | 10 | none |
| 768 | yes | 742 × 417 | 10 | none |
| 1440 | yes | 912 × 513 | 10 | none |
| 1920 | yes | 1010 × 568 | 10 | none |

No page errors at any width. The episode sidebar stays in the v2 shell at all
widths; inside the player the v1 chrome keeps its own responsive rules.

## Behaviour

| Item | Result | Evidence |
|------|--------|----------|
| `k` / space toggle playback | pass | `pausedAfterK: true`, space flips it back |
| `←` / `→` seek ±10 s | pass | 5 → 15 → 5 on the placeholder VOD |
| `m` mute | pass | `muted: true`, second press restores |
| `c` captions | pass | `['showing','showing']` → `['showing']`; the English track carries 3 cues |
| Centre −10 / play / +10 cluster | pass | 10 chrome buttons render at every width; the centre label flips `Pause` → `Play` when paused |
| Quality menu | pass | `button[title="Video Quality"]` lists `Auto` and `360p`, the renditions the placeholder manifest carries; the list is built from `MANIFEST_PARSED` |
| Resume | pass | API row at 21.69 s reopens the player paused at 22 s |
| Progress throttle | pass | a 22 s play produced exactly one write (the pause flush), matching v1's 30 s window |
| Continue-watching rail | pass | v1 card at 300 px / 16 px radius / `blur(24px) saturate(1.6)`, `EP 1 · SUB`, `10:40 watched`, `44% · just now` |
| Reduced motion | pass | `transition-duration` computes to `1e-06s` on the rail card under `prefers-reduced-motion: reduce` |

## Accessibility

`axe-core` (WCAG 2.0 A + AA) over `.player-v1`: **0 violations**. The first run
found one critical — three icon-only buttons with no accessible name (volume,
the centre play/pause, the subtitle menu). They now carry `aria-label`
(`Volume`, `Play`/`Pause`, `Subtitles`), which changes no pixels.

Touch targets: 5 of the 10 chrome buttons are 40 px, the rest 48 px or larger.
That is the v1 chrome as extracted; shrinking or growing it would break the
layout parity this port exists to preserve. The v2 shell controls around the
player keep the 44 px minimum.

## Known differences

- The subtitle menu button opens the v1 menu but the placeholder stream ships a
  single English track, so the multi-track picker cannot be exercised here.
  Verified to the extent the fixture allows.
- Casting is present in the v1 chrome but has no receiver in the clone.
- The island only loads when `PLAYER_V1=on`; the Svelte player remains the
  fallback and is still what the live domain serves.
