# Schedule parity — `/schedule` and `/api/v1/schedule`

Measured 2026-12-22 against `https://reanime.cz`, with Playwright at 1440x1400 in
three browser timezones (`UTC`, `America/New_York`, `Asia/Tokyo`). Every day of
the week was visited by clicking each `[role="tab"]` and reading
`.card-title` and `.time-value`.

## What the reference does

| Layer      | Behaviour                                                                                                                                                                 |
| ---------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Payload    | `GET /api/v1/schedule?slim=1&week=N` returns `week 0` = the week that **contains today**, `week_start`/`week_end` as `YYYY-MM-DD`, `timezone: "UTC"`, and **28 fields per row** including `description`. |
| Week key   | Derived from the calendar, not from a stored index: on 2026-12-22 `week=0` is 2026-12-21..27, `week=1` is 2026-12-28..2027-01-03.                                          |
| Card text  | `.card-description` holds the stripped synopsis. `.card-title` matches ours title for title. Empty synopses render an empty box, not a placeholder sentence.               |
| Clock      | Server markup prints the stored wall clock (`12:55 PM`); after hydration the same slot shows the **viewer's own zone** (`7:55 AM` in New York, `2:30 AM` in Tokyo).        |
| Day bucket | Each row is bucketed by the **viewer's calendar day**, over the union of the current and neighbouring weeks. Rows whose local day falls outside the shown week are dropped, not wrapped. |
| Default tab| The tab for the viewer's local weekday, with the `tab-today` dot on it.                                                                                                   |

## What we had, and the fixes

1. **`?slim=1` dropped fields.** Our slim projection kept 10 keys and no
   `description`, so every card printed "No description available" while the
   catalogue held the synopsis. `SCHEDULE_SLIM_KEYS` now carries the full 28-key
   row (`src/lib/server/api.ts`), keeping the title compaction and the
   two-size cover trim the page relies on.
2. **`week=0` was a stored index.** The snapshot was synced on 2026-12-16, so key
   `0` still meant 2026-12-14..20 while the reference had moved to 21..27.
   `pickWeek()` now resolves the requested week by date (Monday of
   `today + week*7`) against each stored `week_start`, and returns an empty week
   when it has none — never a neighbour, which would paint one week on two tabs.
3. **Snapshot coverage.** `scripts/sync_schedule.py` now stores weeks -1..2 keyed
   by `week_start`, so the edge cards a shifted timezone needs actually exist.
4. **Clocks were pinned to Eastern.** `etHour` rendered every visitor 7:55 AM.
   `src/lib/time.ts` gained `utcHour`/`localHour`; the page writes `utcHour`
   during SSR (byte-identical to the reference's markup) and swaps to
   `localHour` after `onMount`.
5. **Days were bucketed in UTC.** The page now buckets the current week plus its
   two neighbours by the viewer's local date and sorts each day by timestamp, so
   Tokyo's Monday opens at 12:01 AM and New York's Monday holds 6 cards, exactly
   as upstream.

## Verification

Per-day card counts, all seven tabs:

| Zone             | Reference           | Ours                |
| ---------------- | ------------------- | ------------------- |
| UTC              | 7,13,19,13,19,27,22 | 7,13,19,13,19,27,22 |
| America/New_York | 6,13,20,14,24,21,21 | 6,13,20,14,24,21,21 |
| Asia/Tokyo       | 12,8,17,14,20,28,33 | 12,8,17,14,20,28,33 |

Time sequences inside each day match as well (e.g. Tokyo Monday
`12:01 AM, 12:15 AM, 1:00 AM, 1:00 AM, 1:06 AM, 1:21 AM, 2:00 AM, 11:00 AM,
9:31 PM, 10:01 PM, 11:30 PM, 11:30 PM`). SSR markup comparison for the first two
cards: reference `12:55 PM` / `1:30 PM`, ours identical.

Screenshots: `docs/parity/schedule-ref-1440.png`, `docs/parity/schedule-ours-1440.png`.

## Known divergence

`week=2` (2027-01-04) returns an empty week; the reference clamps that request and
answers with the 2026-12-28 payload. Nothing in the UI asks for week 2, so the
empty answer is honest rather than a duplicate.

## Home widget (`ScheduleWidget`, `/home`)

Measured the same way, on `/home` in UTC and Asia/Tokyo. The widget is not the
page: it prints a **24-hour, zero-padded** clock (`12:55`, `13:30`, `02:30`) rather
than `12:55 PM`, groups by the viewer's calendar day the same way the page does,
and banners a release whose `airing_status` is `delayed-air`.

Ours now matches row for row, character for character, in both zones:

| Zone      | Rows (reference = ours)                                                                                                                                          |
| --------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| UTC       | `12:55 Nia Liston…`, `13:30 The Cold Sato-san…`, `14:30 Battle Spirits…`, `14:30 Super Psychic Policeman Chojo…`, `14:31 Suikoden…`, `15:30 …`, `15:30 …`, `16:00 …`, `16:30 Chitose…` |
| Asia/Tokyo| `02:30 MAGICAL GIRL RAISING PROJECT…`, `Delayed 07:40 Chiikawa…`, `21:55 Nia Liston…`, `22:30 The Cold Sato-san…`, `23:00 Chitose…`, `23:30 Battle Spirits…`, `23:30 Super Psychic…`, `23:31 Suikoden…` |

Three fixes got it there: the clock format and viewer-zone swap, local-day
bucketing inside the widget, and `isDelayed` reading `airing_status ===
'delayed-air'` instead of `delayed_until`. The home bundle's lean schedule
projection now carries `airing_status` for that last one.

Still open: on a delayed day the reference renders four `Delayed` strings where we
render three (card state and badge count match; the fourth is likely a
screen-reader-only label we have not located yet).
