# Watch page — extracted spec

Route: `/watch/{anime_id}?ep={n}&lang={sub|dub|hsub}&server={HD-2|HD-1|…}`
Reference: `https://reanime.cz/watch/attack-on-titan-season-2-nn7gs9` (logged out, 1440/390).
Evidence: `docs/parity/up-watch-1440.png`, `up-watch-390.png`, DOM dumps in `.tmp/rn-spec*.mjs`
output, and the HTML captured while building the page.

## Layout

| Box | 1440 | Notes |
| --- | --- | --- |
| page wrapper | `mt-4 px-2 lg:px-4 xl:px-8` | sits under the 64 px header |
| columns | `flex gap-4 lg:flex-row lg:justify-center` | player column + episode rail |
| player column | 912 × auto, `flex-1 min-w-0` | capped at `calc((100lvh / var(--vz)) - 9rem)` so a tall player never pushes the rail off-screen |
| episode rail | 374 (`clamp(300px, 26vw / var(--vz), 380px)`) | `shrink-0`, own scroll area |
| about block | `mt-6 grid gap-6 lg:grid-cols-[1fr_440px]` | below the fold, 2xl hides the inline copy |

## Player shell

- `relative aspect-video w-full overflow-hidden rounded-lg bg-black`, black letterboxing.
- Upstream mounts a third-party iframe (`https://flixcloud.cc/e/<id>?v=2&autoPlay=true…`), so the
  chrome inside the frame is not theirs and not reproducible: the clone runs its own ArtPlayer
  instance in the same box and themes it with `var(--primary)` so it reads as part of the page.
- Theatre mode: `z-40`, `h-[80vh]`, `!aspect-auto`.

## Notice bar

`mt-1 mb-2.5 flex items-center gap-2 rounded-md bg-primary/30 px-3 py-2 text-xs text-white opacity-90 lg:text-sm`
with a 16 px flag icon. Copy: “If episode is not working, please report it, and we will fix it as
soon as possible.”

## Toolbar row

- Left: watcher pill — `bg-card-background rounded-md px-2.5 py-1 sm:px-3`, 2 px primary gradient
  underline, ping dot, `font-mono` count (`text-[11px] sm:text-xs`), `watching` in
  `text-[9px] tracking-widest uppercase text-zinc-500`.
- Right: eight 24 px-tall buttons, `bg-card-background rounded-md px-2 py-1 sm:px-2.5`, icon 16 px.
  Labels (`text-[11px] uppercase`) only render once the toolbar container reaches **920 px** —
  at 1440 the row is icon-only.
- Order and accessible names (verbatim): Theater Mode, Keyboard Shortcuts, Create Watch2Gether
  Room, Auto Play, Auto Next, Auto Skip Intro & Outro, Add to Watchlist, Report an Issue.
- Active tools take `text-primary`; the count pill stays on the left (`mr-auto`).

## Servers card

Two renderings of the same data; both list **every audio track the title has**, in the order
SUB, DUB, H-SUB, with the live one highlighted.

Desktop (`lg:block`): `flex xl:flex-row xl:items-center xl:gap-2`

- “You are Watching” card: `bg-card-background rounded-lg p-4 xl:w-2/6`, centred stack —
  `text-xs xl:text-sm text-zinc-400` label, `Episode N` under it, hint in `text-zinc-500`.
- Servers card: `bg-card-background flex-col gap-2.5 rounded-lg px-4 py-3 lg:px-6 xl:px-8`.
  - row: `flex items-center gap-3`, label `w-[70px] text-xs font-bold tracking-wider text-zinc-400`.
  - buttons: `rounded-md border px-5 py-1.5 text-xs font-semibold tracking-wide`;
    active `border-primary/50 bg-primary text-black shadow-md`,
    idle `border-white/5 bg-white/[0.06] text-zinc-400 hover:bg-white/10 hover:text-white`.
  - server names are slots, not providers: **HD-2** (best), **HD-1**, then HD-3, HD-4.

Mobile (`lg:hidden`): one card `px-4 py-3`, header centred (“You are watching Episode N” +
11 px hint), rows with `min-w-[65px]` labels and a segmented group —
`flex flex-1 rounded-lg bg-black/40 p-1 ring-1 ring-white/5` holding
`flex-1 rounded-md py-1.5 text-[11px] font-semibold` buttons; active `bg-primary text-black shadow-md`.

Rows with no source are dropped (upstream always has all three; we only show a row we can fill).
While a track is still resolving the row shows a muted “Resolving…” pill so the card keeps its shape.

## Episode rail

- Header: `Episodes` (`text-xl font-bold`) + count in `text-zinc-400`.
- Controls right: segmented ALL / SUB / DUB (`bg-white/[0.06]`, active `bg-black text-white`),
  grid toggle, spoiler-shield toggle (eye).
- Search: `rounded-lg border border-white/[0.08] bg-white/[0.04] px-3 py-2 pr-10 text-xs`,
  magnifier on the right, filters the list live.
- Card (`ep-card`): thumb 96 px wide, `01.` zero-padded number, 2-line title, 2-line synopsis,
  `SUB` / `DUB` chips (9 px uppercase, DUB chip in primary), air date right-aligned
  (`APR 1, 2017`), hover raises the border to `primary/40`.
- Only the **playing** card carries the 3 px primary notch on the left edge, the primary title
  colour and the diagonal scrim; watched cards drop to 55 % opacity.
- Spoiler shield: episodes after the current one show a blurred placeholder and
  “Hidden until you watch”.

## States

- Resolving: player area shows “Finding a source…” with an indeterminate primary bar.
- Failure: “Playback failed”, the resolver's reason, and a Retry button.
- No servers: “No streaming servers available”.
- Unknown id: “Unknown Title” shell, empty card, no requests.

## Source health (2026-12-16)

Provider playlists are not proof that a source plays. One sweep handed out a
master playlist whose 234 segments all answered `404 {"error":"Item not found"}`
from the CDN, and the player sat on an error card even though the resolver had
"verified" the source.

Three changes close that gap:

1. **Probe one segment.** `measure()` used to stop at "the playlist parsed". It
   now reads one byte of the first segment; `403/404/410` marks the source dead
   so the resolver moves on to the next provider.
2. **Short cache, eviction on death.** Resolve results live three minutes
   (`STREAM_CACHE_TTL_MS`) instead of ten, and a `403/404/410` from the CDN in
   `/api/v1/stream/segment` or `/manifest` calls `evictStreams(url)`, which drops
   the cached resolution that handed the dead link out.
3. **One retry in the player.** After the configured-edge fallback, a fatal HLS
   error calls the page's `refreshStream()`, which re-resolves with `fresh=1`
   and swaps in the new URL for the same server.

Verified on `/watch/naruto-bjfend`: `readyState 4`, duration `23:20`, 376 s
buffered, zero console errors (`docs/parity/watch-playing-1280.png`).
