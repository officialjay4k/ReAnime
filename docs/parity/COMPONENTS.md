# Component parity: profile, leaderboard, notifications, carousel, header, random, W2G, focus ring, Christmas

Checked against the live reference on 2026-12-21 at 1440 px, logged out, by comparing the
rendered DOM of each route rather than by eye.

## Random

`/random` is a redirect to a random title on both sites (`/anime/hinamatsuri-43jyhv` there,
`/anime/call-of-the-night-6yx26u` here). Same mechanic, different draw — nothing to fix.

## Leaderboard

Both render `HALL OF FAME` with `Top Comments` and `Top Anime`. The reference fills 30
images where we fill 5 because its ranked rows carry decorated avatars
(`static.anicdn.cc/avatar-decorations/…`) and it has thousands of commenters. We have two
real accounts and no seeded data, so the rows are simply shorter. The layout, the section
order and the `This Week` range control match.

## Notifications

Identical, including the signed-out state: `Notifications`, `Sign in Required`, "Log in to
your account to see your latest updates and activity alerts."

## Watch2Gether

Same shell (`Watch2Gether`, `Open rooms`). The reference lists 16 avatars and 21 links
because its rooms are live; ours has no parties and says `No parties right now`. That is a
data difference, not a layout one — seeding rooms is against the project rules.

## Header

Same furniture in the same order: search box with `⌘ S`, `EN JP` title-language toggle,
`Try it`, `Sign In`, then `Less` / `Hide sidebar`. No `<header>` element on either site.

## Focus ring

The reference answers keyboard Tab with `outline-style: none` on every stop: it is
unusable without a mouse. We draw `2px solid var(--primary)` at `2px` offset. That is a
deliberate accessibility improvement (WCAG 2.4.7) and stays.

## Christmas

The reference ships three pieces: `XmasSnow` (three parallax snow tiles), `XmasSwitchOverlay`
(ice flash, crystal, shatter) and the frost theme. We already had the theme, the toggle, the
frost logo and the switch overlay. The snow was the missing piece:

- `static/xmas/snow-{far,mid,near}.webp` — copied from the reference (1.7/2.8/4.9 KB).
- `XmasSnow.svelte` now reproduces the reference's DOM exactly:
  `div.xs.xs-showers.xs-deep(.xs-thin)` → `.xs-veil` → three `.xs-tilt` layers, with
  `.xs-flurry` inside the middle one, and `--xs-peak` / `--xs-len` set from the amount.
- Behaviour matches too: one 10.5 s shower when the theme arrives (not an endless loop),
  `xs-on` dropped afterwards so the overlay is `display: none`, `prefers-reduced-motion`
  hides it, and the watch page keeps the theme without the flurry.

Verified locally: class string `xs c-1lu0cs7 xs-showers xs-deep xs-on`, computed opacity
`0.86`, `background-image: url(/xmas/snow-far.webp)`, and after 10.5 s the `xs-on` class is
gone and `display` is `none` — the same states the reference passes through.

## Landing languages

The reference answers `/en`, `/it` and `/si` with the landing page (200, English content,
`/xx/` → 308 `/xx`) and keeps a `display:none` row of `en it si` links in the hero. We now
do the same: three routes render the landing component and the hidden row sits after
`Explore the Catalog`.
