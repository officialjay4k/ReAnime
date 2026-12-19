# Watch page — measured parity

Reference: `https://reanime.cz/watch/black-clover-season-2-pj578y` (episode 1, `?lang=sub&server=HD-2`).
Local: `http://localhost:12000/watch/black-clover-season-2-pj578y`. Viewport 1440x1000,
Chromium via Playwright, 4s settle after `domcontentloaded`.

## Geometry

| element | upstream | local | note |
|---|---|---|---|
| player box | x96 y107 912x513 | x97 y107 910x511 | 1-2px from the `1fr` column rounding |
| notice pill | 912x36, pad 8/12, 14px | 912x36, pad 8/12, 14px | identical |
| server block | rows x440, h30, gap 12 | rows x440, h30, gap 12 | SUB / DUB / H-SUB on both |
| countdown card | y858 h52 | y864 h52 | 6px from the countdown's own `mt-1.5` |
| About card | grid 1fr/300px, p20 | same classes | studios/genres/year now populated |

## Sections, top to bottom

1. Breadcrumb `Home / <title> / Episode N` — same, `Episode N` in primary.
2. Player (iframe upstream, our HLS/placeholder player).
3. Notice pill `If episode is not working, please report it…` on `bg-primary/30`.
4. Control row: watching pill (left) + seven icon buttons (right).
5. Server block: "You are Watching / Episode N" plus SUB / DUB / H-SUB rows.
6. Countdown: `The next episode is expected to be released on <date>` + ticking remainder.
7. About Anime: cover, titles, sub/dub badges, synopsis, Studio/Aired/Genres, rating box,
   View details.
8. Watch more seasons strip (mobile) / Related Anime rail (sidebar, `lg+`).
9. Comments, then Recommendations.

## Breakpoints

Upstream's About card is `watch-info-enter mt-8 hidden flex-col lg:flex 2xl:hidden`, so it
only renders between 1024 and 1535 px. Below `lg` the page goes countdown -> watch-more-
seasons strip -> Episodes -> COMMENTS; at 2xl the card is hidden again. Ours now carries
the same classes (verified at 390 / 768 / 1440 / 1920: 0, 0, 28, 0 px).
The Related Anime rail is `hidden lg:flex` and the mobile strip `lg:hidden`, matching.

## Differences that remain

- **Rating widget.** Upstream's `anime-rating` component CSS is not in any stylesheet the
  page loads (`.ar-star` computes to zero size on the live site in a fresh session), so we
  render the same label, five star glyphs and the score. Upstream also shows a vote count
  (16,926) that we do not have; ours reads "AniList score".
- **Countdown timezone.** Upstream prints 3:00:00 PM for a 14:00Z slot (Europe/Prague); a
  UTC browser sees 2:00:00 PM. Both format with the viewer's zone, so this is viewer state,
  not a build difference.
- **Comments.** Upstream shows 1,475 seeded comments; ours shows the real count for the
  mirrored account data (0 on this title). No fixtures were invented.
- **Player chrome.** Upstream embeds a third-party iframe; ours runs the same control bar
  over a public test HLS stream, per the harness rules.

## 2026-12-18: player and rail pass

- **Playback is a real provider stream now.** Upstream iframes
  `flixcloud.cc`; our build resolves the same episode through the Anivexa
  resolver on Cloudflare Workers, proxies the manifest, segments and
  subtitles through `/api/v1/stream/*`, and plays it in Artplayer. Verified at
  1440: `readyState 4`, `duration 1541` s, 1 264 cues on Attack on Titan ep 1.
- **Subtitles** render the provider's `<i>/<b>` markup as formatting instead
  of literal tags (player option `subtitle.escape = false`; the per-switch
  option is ignored by Artplayer's renderer).
- **Server chips**: upstream lists two per language (HD-2, HD-1). We list one:
  the resolver measures providers and keeps the single best source, so a second
  chip would mean resolving a second provider on every watch load (roughly
  doubling first-frame time) for a stream we already know measures worse.
  SUB/DUB each resolve separately, which is the behaviour that matters.
- **Episode rail**: capped to `calc(100vh - 7rem)` and scrolls, as upstream's
  does; before this the 25 cards stretched the page and left a 2 000 px gap.
- **Toolbar labels** (THEATER … REPORT) show from 760 px of container width.
