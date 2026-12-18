# Requests pool, share popup and the leaderboard controls

## Availability logic (the rule behind the buttons)

Verified against live payloads on five titles across every status:

| Title | Status | sub/dub | playable | `can_watch` | `can_request` | Button |
|---|---|---|---|---|---|---|
| Attack on Titan | Finished | 25/25 | 25 | true | false | **Watch Now** |
| Apothecary Diaries S3 | Releasing | 11/9 | 11 | true | false | **Watch Now** |
| Dandadan 3rd Season | Not Yet Released | 0/0 | 0 | false | **false** | **Upcoming** (disabled) |
| Ten Count | Cancelled | 0/0 | 0 | false | **true** | **Request to be Added** |
| One Piece | Releasing | 1180/1164 | 30 | true | false | **Watch Now** |

So the three states are exclusive and ordered:

1. **Watch Now** — `can_watch`: at least one playable episode exists.
2. **Upcoming** — nothing to watch *and* not released yet (`status === "Not Yet Released"`).
   Rendered as a **disabled** primary button with a clock icon, `opacity-50`,
   `cursor-not-allowed`. It is not clickable; the request pool never contains
   unreleased titles.
3. **Request to be Added** — nothing to watch but released/airing/cancelled.
   Primary button with a circled plus.

Markup, exactly:

```html
<!-- Upcoming -->
<button disabled class="inline-flex h-9 cursor-not-allowed items-center gap-2 rounded-md px-4 py-2
  text-sm font-medium opacity-50" style="background: var(--primary); color: black;">
  <svg class="h-4 w-4" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
    <circle cx="12" cy="12" r="10"/><polyline points="12,6 12,12 16,14"/></svg> Upcoming</button>

<!-- Request to be Added -->
<button class="inline-flex h-9 items-center gap-2 rounded-md px-4 py-2 text-sm font-medium shadow
  transition hover:scale-102 hover:shadow-lg disabled:opacity-50 disabled:hover:scale-100"
  style="background: var(--primary); color: black;">
  <svg class="h-4 w-4" …><circle cx="12" cy="12" r="10"/><line x1="12" y1="8" x2="12" y2="16"/>
  <line x1="8" y1="12" x2="16" y2="12"/></svg> Request to be Added</button>
```

After requesting, the same slot becomes a **disabled** button reading
`Requested · #504` with a `?` help chip.

## Request write

```
POST /api/v1/requests/{slug}          (no body)
→ 200 {"userId":"…","animeId":"8bsw3z","status":"PENDING",
        "createdAt":"2026-12-17T19:24:11.237957637-06:00",
        "requestRank":504,"requestCount":23}
```

- `animeId` is the **short id**, not the slug: `ten-count-8bsw3z` → `8bsw3z`.
- One row per user per anime; the same call twice returns the existing row.
- Statuses seen: `PENDING`, `SOLVED` (with `solvedAt`). SOLVED is what happens when
  the title is added — that is the hook for "the anime you requested is here".
- `GET /api/v1/requests/` returns the caller's rows (bare array), newest last.
- Detail payload mirrors it: `requested`, `request_rank`, `request_count`.

`request_rank` is the queue position (504 for a low-traffic title), while
`request_count` (23) is clearly **not** the total — the page shows 4,648 people
waiting on the top title. Treat `request_count` as recent momentum and rank as
the lifetime queue.

## The requests page

`/requests`, server-rendered (no XHR beyond the shared shell):

```
Anime Requests
69,660 pending requests across 4,385 titles
[ Most Requested ] [ Recently Requested ] [ Longest Waiting ] [ A–Z ]

#1   4648   Solo Leveling -ReAwakening-
            Last requested 59 minutes ago · 4648 people waiting · In queue · 7 months ago   [Request]
```

- The count is `pending requests` vs `titles`, both site-wide.
- Each row: rank, request count, cover, title, last-requested relative time,
  "N people waiting", queue age, and a Request button (so you can add yours from
  the list).
- Four sorts, exactly those labels.

## Share popup

Opened from the **Share** button on an anime page (and profile/friends pages).

```
┌──────────────────────────────────────────┐
│ ▁▁▁▁ gradient primary bar (h-1)          │
│ Share Anime                              │  text-2xl font-black tracking-tight
│ Share "Attack on Titan" with your friends│  text-sm text-gray-500, line-clamp-1
│                                          │
│  [ X ] [ FACEBOOK ] [ WHATSAPP ] [ TELEGRAM ]   ← 4-col grid, h-20 tiles
│                                          │
│  [ Copy Link ]            [ Close ]      │
└──────────────────────────────────────────┘
```

- Dialog: `sm:max-w-[420px]`, `rounded-lg`, `border-white/[0.08]`, `bg-[#0a0a0a]`,
  `shadow-2xl shadow-black/60`; overlay `bg-black/95` at `z-[10001]`, content
  `z-[10002]`; bits-ui enter/exit `fade-in-0 zoom-in-95` at `duration-200`.
- Header block: `px-7 pt-7 pb-5` with a blurred glow
  (`-top-10 h-32 w-64 bg-primary/10 blur-3xl`).
- Tiles: `h-20 rounded-xl border-white/[0.05] bg-white/[0.02]`,
  hover `-translate-y-0.5` + `bg-white/[0.06]` + `shadow-lg shadow-black/50`,
  radial highlight overlay fading in, icon `size-6`, uppercase 10–11 px label.
- Targets are exactly X, Facebook, WhatsApp, Telegram, then Copy Link.

## Leaderboard controls

Three independent range dropdowns, one per section, all with the same options:

```
TODAY   THIS WEEK   THIS MONTH
```

Sections and their chrome:

| Section | Heading | Controls |
|---|---|---|
| Top comments | `HALL OF FAME` / `TOP COMMENTS` | range dropdown + `VIEW ALL 20` |
| Global ranking | `GLOBAL RANKING` / `THIS WEEK • TOP 10` | range dropdown |
| Top anime | `TOP ANIME` | range dropdown + `VIEW ALL 20` |

Ranking body: podium for #1–3 with `TOTAL XP`, then `THE CONTENDERS` table for
#4–10 with `XP` and `LVL` columns. Comment rows carry three numbers under each
entry (upvotes, downvotes, replies) and a relative timestamp.

`VIEW ALL 20` must disappear when its board has no rows — that is the fix we owe
on the anime board.
