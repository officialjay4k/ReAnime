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
