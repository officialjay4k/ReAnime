# Playback audit — ug000022 / ug000021

Live build: `56c7a78` (`GET /api/v1/health` → `build.commit`).
Local build for the same runs: `ADAPTER=node` on `127.0.0.1:12001`.
Signed-in Playwright runs, screenshots in `docs/parity/matrix/`.

## Suites

Two suites, 16 scenarios, run against local and again against live:

- `.tmp/playback-matrix.mjs` — the eight flows a viewer actually takes.
- `.tmp/deep2.mjs` — the eight edge cases that broke before.

Both are signed in with the audit account, 1440×1000 unless a case asks for 390 or 1920.

| # | Scenario | Local | Live |
| - | -------- | ----- | ---- |
| 1 | sub ep1 plays | pass | pass |
| 2 | dub ep3 plays on a dub chip | pass | pass |
| 3 | no-dub episode: row says unavailable, sub plays | pass | pass |
| 4 | network error shows a state and recovers | pass | pass |
| 5 | rapid episode switch ends playing ep4 | pass | pass |
| 6 | rapid provider switch ends playing | pass | pass |
| 7 | mobile dub ep3 plays (390) | pass | pass |
| 8 | dub choice survives reload | pass | pass |
| 9 | H-SUB chip plays | pass | pass |
| 10 | missing episode redirects to a real one | pass | pass |
| 11 | volume survives reload | pass | pass |
| 12 | auto next toggles its state | pass | pass |
| 13 | end of episode advances or stops cleanly | pass | pass |
| 14 | picture-in-picture available | pass | pass |
| 15 | theater mode widens the player at 1920 | pass | pass |
| 16 | dead segments surface a state | pass | pass |

Result files: `docs/parity/matrix/results.json`, `.tmp/deep2-results.json`.

## What changed in this pass

Extraction, not invention: each item below is a behaviour the page already
promised and did not keep.

- **A listed key that did nothing.** The shortcuts panel listed `T` (theatre),
  `N`/`P` (next/previous episode) and `,`/`.` (frame step). Nothing bound them,
  because the player's key map stops at its own transport controls. The watch
  page now binds the four navigation keys and `,`/`.` step a frame while paused.
  Measured: player width 1056 → 1728 px on `T` at 1920.
- **A source that dies mid-episode.** Segments that stop arriving left the
  spinner up forever. A twelve-second stall watchdog now hands the failure to the
  page, which probes and switches; a second stall in a row says the row is dead
  instead of probing it again. The notice stays on screen during the retry chain
  instead of blinking off every few seconds.
- **Volume written anywhere now sticks.** `video:volumechange` persisted only the
  shell's slider state, so a level set by the browser or a keyboard gesture was
  lost on reload. It reads the element's own `volume`/`muted`.
- **A missing episode in the address bar.** `?ep=` naming an episode the title
  does not have now rewrites to the nearest real one instead of showing an empty
  player.
- **The dub row argued with itself.** Three separate faults, one symptom — a
  spinner on "Resolving…" that never resolved, or a row that vanished:
  1. a resolver answering a dub request with subtitled rows had them published
     under the dub key, so the track looked answered and the row had nothing to
     draw;
  2. a slow ask that ran out of its window was retried as a network miss
     instead of being counted as a dub answer, so the ladder never ended;
  3. the request flag was recomputed from the track after a fallback had already
     moved it to `sub`, so the row could conclude no dub was ever asked for.

  The row now follows what this episode's resolver answered — zero dub rows
  means `DUB UNAVAILABLE` plus the notice, while the subtitled source plays
  underneath. Verified on `looking-back-at-it-all-the-dragon-ball-z-year-end-show-95hqqk`
  (1 episode, `dubbed: 0`): row and notice appear at 16–20 s, picture at
  `readyState 4`.

## Screenshots

`docs/parity/matrix/01…08` are the flows, `deep-*` the edge cases:
`deep-1920.png`, `deep-mobile-390.png`, `deep-hsub-1440.png`,
`deep-missing-episode.png`, `deep-dead-segments.png`, `ep4-dub-live.png`,
`nodub-live-final-1440.png` (the dub-less row and notice, live) and
`theater-key-live-1440.png` (the player after `T`, live).

## Not covered

- Real iOS Safari and Android Chrome: only desktop Chromium and the WebKit engine
  through Playwright were driven.
- Chromecast and AirPlay: the buttons exist and are wired to the platform APIs,
  no receiver was available to cast to.
- DRM-protected sources: the ladder never hands one back, so it is untested.

## Known latency, not faults

- A total outage (every row dead at once) takes 16–48 s to reach the notice,
  because the player probes each row before it gives up. A single dead row is
  seconds. The notice and its Try again button stay up once reached.
- One Piece episode 1180 has no working source upstream (the provider answers
  with playlists whose segments 502). It ends on the notice; nothing to fix on
  our side until the provider serves it.

## Reopen sweep — 13 scenarios, 664 unit tests, live `690d1ec`

The cards were reopened after the first close, so this pass went looking for the
bugs a viewer meets after the picture is already up. A third suite,
`.tmp/audit3.mjs`, covers them; it is stricter than the first two about what
"playing" means (the playhead has to advance across two samples, so a source
swap cannot be mistaken for playback).

| # | Scenario | Local | Live |
| - | -------- | ----- | ---- |
| 1 | sub ep1 plays | pass | pass |
| 2 | dub ep3 plays | pass | pass |
| 3 | no-dub episode: row reads unavailable, sub plays | pass | pass |
| 4 | quality: a fixed level applies | pass | pass |
| 5 | quality: Auto returns to adaptive | pass | pass |
| 6 | subtitle menu: Off hides captions | pass | pass |
| 7 | subtitle menu: the track can be turned back on | pass | pass |
| 8 | server switch keeps the playhead | pass | pass |
| 9 | unknown `?server=` recovers to a working row | pass | pass |
| 10 | autoplay blocked: the click starts playback | pass | pass |
| 11 | a finished episode starts from the top | pass | pass |
| 12 | 390: no horizontal overflow, picture fits | pass | pass |
| 13 | resolver down: honest state or prefill, never a bare spinner | pass | pass |

Result: **13/13 local** (`/tmp/audit3-local4.log`) and **13/13 live**
(`/tmp/audit3-live3.log`), with the earlier suites re-run on the same build —
`playback-matrix` 8/8 (`/tmp/matrix-live6.log`), `deep2` 8/8
(`/tmp/deep2-live3.log`) — and `vitest` 664/664 over 98 files.

### Four bugs the sweep found, and where each was

1. **A finished episode replayed its last seconds.** `initialTime` resumed from
   any stored position, including 98%. The resume button already refused to
   offer a position past `RESUME_THRESHOLD` (92%); the watch page now applies the
   same line through `resumeStart()` in `src/lib/player-v1/progress.ts`.
2. **Switching servers lost the place.** The player is keyed on
   `episode-lang-server-retry`, so every switch remounts it, and the remount read
   `initialTime` from state that only updated with the episode. `pickSource` and
   both retry paths now read the playhead off the element (`rememberPlayhead`)
   and the new source opens where the old one stopped.
3. **The centre button could pause instead of play.** It decided by
   `video.paused`, and a play request the source aborted leaves the element
   unpaused with nothing buffered — so the click that meant "start" became a
   pause. It now follows what the button says (`isPlaying`).
4. **A play intent died with the source.** Under a browser that blocks autoplay,
   a swap mid-click left a paused player with no explanation. The intent is kept
   across the remount (`wantsPlayRef`), honoured on `canplay`, and covered by a
   bounded poll for the swaps that finish buffering without one.

### Screenshots (live `690d1ec`, signed in, 1440×1000)

- `docs/parity/matrix/live-quality-level-1440.png` — a fixed level applied, then
  Auto back to adaptive.
- `docs/parity/matrix/live-subs-off-1440.png` — captions off from the menu.
- `docs/parity/matrix/live-switch-carried-1440.png` — HD-1 dead, the ladder on
  HD-4, playhead carried from 47.2 s to 51.8 s.

### Known latencies, unchanged by this pass

- A row that is dead for the viewer costs the failover its probe window (~8 s on
  live before the ladder takes over). The chip updates and the place is kept;
  the wait is the price of probing the row the viewer asked for first.
- The below-player *server* row on live carries the manifest the page was
  rendered with; a late resolve adds rows (HD-7, H-SUB) a few seconds in.

### Which build these numbers describe

Every number above comes from `690d1ec`, the commit that carries the four player
fixes. Three commits landed on top of it before the docs were written —
`816a5dd`, `2a841bd`, `e47fbb6`, `3b96565` (another card's settings row and its
probe notes) and `b682371` (this document) — none of which touch the player.
Live serves `b682371` (`build.commit` from `GET /api/v1/health`), and a signed-in
smoke on that build played episode 1 at 1080p with the playhead advancing across
two samples. Documentation-only pushes do not produce a deployment, so the
running commit can trail `main`; read `build.commit` before quoting a SHA.

## 2026-12-23 — Continuous sweep: 17 cases, and the 500 behind "Unknown Title"

A Playwright sweep (`.tmp/audit4.mjs`, 17 cases, each in a fresh context) ran
against the worker at 1440 and 390. It found three defects and one stale-cache
illusion.

### Fixed

1. **A paused viewer was started by a failover.** Picking another server while
   paused looked correct only because the swap's own pause looked like intent.
   The page now reads the player's intent (`onPlaybackStateChange`'s third
   argument, which ignores the pause a swap causes on an unbuffered element)
   instead of `video.paused`.
2. **A chosen rendition was forgotten by a failover.** `VideoPlayer` now keeps
   the level in `ch_quality` beside `ch_volume` and the subtitle keys, so a
   remount lands on the same rendition; the manifest loads one retry at an 8 s
   timeout, so a dead host reaches the ladder sooner.
3. **`/api/v1/watch` answered 500 under load** — *the* serious one. Three
   module-level caches handed one request's promise to another (`race.ts`'s
   in-flight resolve, `news-feed.ts`'s refresh, `db.ts`'s `initStore`,
   `refreshStore` and `flush`). Workers refuse to settle a promise outside the
   request that created it, so the second caller failed immediately with
   "This promise was created by a request that has since ended". The watch page
   turns that into `anime: null`, so it rendered **Unknown Title** with an empty
   id, hit `/api/v1/watch//presence` 404s and spun on "Gathering providers.."
   forever. Every cache now holds plain data and each caller waits on its own
   timers; a leader that dies costs a duplicate read, not a failed request.

### Harness corrections (these were test bugs, not player bugs)

- A programmatic `video.pause()` does not stick: the player's intent poll
  restarts playback, by design. Cases pause through the UI (`Space`).
- libass tracks are `kind="metadata"`, so a subtitle check must read the
  caption button (`title="Subtitles: off"`), not `textTracks`.
- Theatre is page state; a full navigation resets it. The theatre cases stay in
  one page.

### Results

| Where | Cases | Result |
| --- | --- | --- |
| live `ch.4kun.top`, `5b91d06` | 22 | **22/22.** reload resumes 63.3→69.8; finished episode starts at 4 s of 1477; language switch 48.0→50.6; paused switch stays at 71.8 paused; rendition 480p held across a switch and a reload; subs stay off; theatre 1056→1728 px; 390 has no overflow; space/→/m all work; the server-side position survives without localStorage (90.2 s); the dub row plays episodes 3 and 4; a paused viewer stays at 71.8 through a dead host and resumes at 75.7 on play |
| live `ch.4kun.top`, `a10d8c1` | 18 endpoint probes | **18/18 `200`** (12 concurrent + 6 serial) on two titles, each carrying anime, 4–5 servers and 2 subtitle tracks |

### One case changed meaning, not behaviour

"a fixed level survives a server switch" failed twice on live for a reason the
player cannot fix: HD-2 offers `1080p` and `480p`, HD-4 offers **only `1080p`**
(`ladder: [1080]`). The preference still persists (`saved: 480`), but the host
has nothing at or below it, so the picture plays the only rendition. The case now
reads the new host's ladder and expects the pick when it exists, otherwise that
host's lowest step — and the player matches a pick to the closest step at or
below it instead of jumping to the top when a ladder differs (360/720/1080 where
the other was 480).

Before the server fix the same endpoint answered `500` on two of three probes
(0.1–0.3 s, the dead-promise message) and the watch page never got a player.
