# Rank tiers: colour, badge and card treatment

Ten tiers, not nine. The public guide stops at Radiant (level 80); the client
ships a tenth, **Eternal**, which is the level-100 tier. Everything here is the
literal style table from the rank component (`chunks/CBqDP2jE`).

| Tier | Levels | Colour | Badge | Card border | Card background | Glow |
|---|---|---|---|---|---|---|
| Basic | 1–9 | `#a3e635` | `bg-primary` | `border-white/10` | `bg-black/70` | `shadow-[0_4px_12px_rgba(0,0,0,0.8)]` |
| Bronze | 10–19 | `#f97316` | `bg-[#f97316]` | `border-[#f97316]/40` | `bg-gradient-to-r from-[#431407]/90 to-[#7c2d12]/90` | `shadow-[0_4px_10px_rgba(249,115,22,0.3)]` |
| Silver | 20–29 | `#06b6d4` | `bg-[#06b6d4]` | `border-[#06b6d4]/50` | `bg-gradient-to-r from-[#083344]/90 to-[#164e63]/90` | `shadow-[0_4px_15px_rgba(6,182,212,0.4)]` |
| Gold | 30–39 | `#eab308` | `bg-[#eab308]` | `border-[#eab308]/60` | `bg-gradient-to-r from-[#422006]/90 to-[#713f12]/90` | `shadow-[0_4px_20px_rgba(234,179,8,0.5)]` |
| Platinum | 40–49 | `#14b8a6` | `bg-[#14b8a6]` | `border-[#14b8a6]/60` | `bg-gradient-to-r from-[#042f2e]/90 to-[#115e59]/90` | `shadow-[0_4px_20px_rgba(20,184,166,0.5)]` |
| Emerald | 50–59 | `#10b981` | `bg-[#10b981]` | `border-[#10b981]/60` | `bg-gradient-to-r from-[#022c22]/90 to-[#065f46]/90` | `shadow-[0_4px_20px_rgba(16,185,129,0.5)]` |
| Ruby | 60–69 | `#ef4444` | `bg-[#ef4444]` | `border-[#ef4444]/60` | `bg-gradient-to-r from-[#450a0a]/90 to-[#991b1b]/90` | `shadow-[0_4px_20px_rgba(239,68,68,0.5)]` |
| Diamond | 70–79 | `#d946ef` | `bg-[#d946ef]` | `border-[#d946ef]/60` | `bg-gradient-to-r from-[#4a044e]/90 to-[#701a75]/90` | `shadow-[0_4px_20px_rgba(217,70,239,0.5)]` |
| Radiant | 80–99 | `#fbbf24` | `bg-gradient-to-r from-[#fbbf24] via-[#f472b6] to-[#38bdf8]` | `border-[#fbbf24]/60` | `bg-gradient-to-r from-[#4a044e]/90 via-[#450a0a]/90 to-[#022c22]/90` | `shadow-[0_4px_20px_rgba(251,191,36,0.6)]` |
| Eternal | 100 | `#dbeafe` | `bg-gradient-to-r from-[#dbeafe] via-[#93c5fd] to-[#818cf8]` | `border-[#93c5fd]/60` | `bg-gradient-to-r from-[#020617]/90 via-[#172554]/90 to-[#1e1b4b]/90` | `shadow-[0_4px_24px_rgba(147,197,253,0.5)]` |

## The name itself

The name is not plain text. Each tier pairs `RankedName` with a trophy glyph
(`tier-trophy-<tier>`) and an animated accent:

- Basic uses `bg-primary` and a lime `#a3e635` accent — the only tier whose
  accent is not its badge colour.
- Radiant and Eternal are gradient badges (`#fbbf24 → #f472b6 → #38bdf8` and
  `#dbeafe → #93c5fd → #818cf8`), the two "metal" tiers.
- The accent text carries a `drop-shadow` of its own colour, which is what makes
  a high-rank name look lit in chat and comments.
- The progress bar swaps a `progress-<tier>` class, so the XP bar is tinted per
  tier on the profile and the `/xp` page.

## Trophy art

Each tier also ships an inline SVG trophy with its own gradient stops (e.g.
bronze `#fdcaa6 → …` on a `#3b2010` disc) and, from platinum up, orbiting
particles defined as `{tilt, at, color}` triples — silver gets two cyan
particles at 0° and 180°, platinum and above get more. That is the "motion" the
guide promises each tier gives your name.
