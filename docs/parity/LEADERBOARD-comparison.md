# Leaderboard — ours vs reference

Reference: `docs/parity/prod-leaderboard-{1440,768,390}.png` (live site, signed
out). Ours: `docs/parity/ours-leaderboard-*.png`, captured with
`node scripts/capture-parity.mjs leaderboard`.

## Matched

| Item | Reference @1440 | Ours @1440 |
| --- | --- | --- |
| Comments column | 96–443 | 96–446 |
| Podium card widths (#2/#1/#3) | 170 / 197 / 150 | 168 / 194 / 141 |
| Top Anime column | 1046–1396 | 1046–1396 |
| Title baseline | y≈168 | y≈168 |
| Podium heights (#2/#1/#3) | 217 / 252 / 176 | 213 / 244 / 179 |
| #3 empty slot | dashed, "OPEN SLOT" / "INVITE A FRIEND" | same |
| Contenders empty state | "RANKS 4–10 ARE OPEN…" | same, follows the limit select |
| Side widgets | heading + "THIS WEEK ⌄" | same |

At 768 the cards land within 8 px of the reference (185/214/155 vs 180/206/151)
and the mobile podium at 390 is within 10 px (30–129 / 137–241 / 262–336 vs
39–137 / 146–241 / 257–336).

## Differences left

- **Centre column sits ~26 px right of the reference.** The app shell insets
  content by the 80 px sidebar while padding stays symmetric, so our container
  centre is 746 px instead of 720. The reference compensates somewhere in its
  grid; at this width the shift is not visible without overlaying the two
  screenshots, so it is left alone rather than pinned with a magic offset.
- **The open-slot sentence wraps to two lines at 390.** The reference fits it on
  one line at ~9 px / 0.15 em. Ours is 9 px / 0.08 em and still wraps by a few
  pixels because the display face is wider; the copy is identical.
- **The range menu lists Today / This Week / This Month.** The reference menu was
  never captured open, so the set is inferred from the label plus the
  `period` values the API accepts. `All time` is absent.
- **Filled #3 slot styling is inferred.** The reference only ever showed the
  empty slot; a real third place uses the bronze border/shadow pair already in
  the vendored sheet.

## Behaviour

- `period` and `limit` change refetches `/api/v1/leaderboard?period=…&limit=…`.
- Below `md` the three columns become a carousel driven by the ‹ › arrows
  (ranking → top anime → top comments → wrap). The arrows live in a persistent
  overlay so they stay reachable on every panel, and they are hidden from `md`
  up to match the reference.
- Every ranked row links to the profile; podium cards link to the profile and
  show the equipped avatar frame when one is set.
