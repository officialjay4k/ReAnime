# ug000003 — the public profile card's 3D, measured

Earlier passes recorded "0 3D constructs" on the reference profile. That was
measured on load and on hover only, and it was wrong: the constructs live on
the **Profile Stats** card that opens from the crest.

## Reference (reanime.cz/@J5rdyn, 1440, guest, 2026-12-23)

Clicking `button.group/crest` (the `LV 23` crest under the avatar) mounts
`div.tilt-wrap` → `div.flip-card` → two `div.card-face`.

```
.tilt-wrap  { perspective: 1100px; touch-action: none; user-select: none }
.flip-card  { transform-style: preserve-3d; transition: transform .6s cubic-bezier(.22,1,.36,1); will-change: transform }
.flip-card.tilting { transition: none }
.card-face  { backface-visibility: hidden }
.card-back  { transform: rotateY(180deg) }
```

Entrance: the wrapper runs `matrix(0.95)` → `none` (~250 ms); the card itself
starts flat.

Pointer tilt, decomposed from its matrix at a 45 % offset:

| corner | rotateY | rotateX |
|---|---|---|
| top-left | +8.10° | +1.14° |
| top-right | −8.10° | −1.14° |
| bottom-right | −8.10° | +1.14° |
| bottom-left | +8.10° | −1.14° |

That is 18° across the half-width, 2.5° across the half-height, leaning
**toward** the pointer.

Flipped, the card's matrix is exactly
`matrix3d(-1,0,0,0, 0,1,0,0, 0,0,-1,0, 0,0,0,1)`.

Content: front `Profile Stats`, `LVL 23`, `USR_ID // @J5rdyn`, five radar
labels (`GRIND / SUPPORT / STREAK / BINGE / YAPPER` with `T-` values),
`Data_Link_Secure`, `SYS.REPORT`; back `NO.052039`,
`Member_Since // 2026.07.28`, `SYS.REPORT`, `@J5rdyn`.

## What was out of line here

`StatsCard.svelte` already carried the same perspective, the same
`preserve-3d` / `.6s cubic-bezier(.22,1,.36,1)` / `transition: none` while
tilting, and the same two faces. Two numbers were wrong:

- `tiltX` used the Y factor (`-dy * 18`) instead of the measured `2.5`, so the
  card pitched seven times too far.
- `tiltY` was `dx * 18`, i.e. it leaned *away* from the pointer.
- The modal popped from `scale(.971)`; the reference starts at `.95`.

The maths now lives in `src/lib/stats-tilt.ts` and is unit-tested in
`tests/stats-tilt.test.ts` (4 cases, no database).

## Fixture verification (`scripts/fixture-harness`, 1440 and 390)

| Measure | Value |
|---|---|
| Tilt at 8 % / 8 % | `matrix3d(0.991308, 0.00241091, -0.131542, …)` → Y ≈ +7.56°, X ≈ +1.05° |
| After "Flip card" | `matrix3d(-1,0,0,0, 0,1,0,0, 0,0,-1,0, 0,0,0,1)` — identical to the reference |
| `aria-pressed` | `true` |
| Page errors | none |

Screenshots: `docs/parity/ug03-stats-{1440,390}-{front,tilt,back}.png`.

## Decision

The reference ships the flip structurally but exposes no trigger in guest
state: the card holds no pointer-cursor element and no button, and clicking
the card leaves it at `matrix(1,0,0,1,0,0)`. Ours exposes the same flip on a
`Flip card` button (`aria-pressed`), which is the only way the back face is
reachable. Keeping that control is a superset of the reference, not a
divergence in look or maths; removing it would strand half the markup.
Logged in `docs/harness/DECISIONS.md`.
