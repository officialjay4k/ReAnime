# Watch rewards: what the server is willing to believe

Episode XP used to be decided by numbers the browser sent:

```json
{ "currentTime": 9999, "duration": 9999 }   // pays an episode that never played
```

Nothing tied the post to a player being open, and the only anti-abuse was the
per-episode ledger key. A script could pay every episode of every series in a
minute, and the account would level up honestly.

## The model now

**A lease.** When the player mounts it asks for one:

```
POST /api/v1/watch/lease  { animeId, episodeId }
→ { lease, expires_at, accounted_secs }
```

The lease is `base64url(claims).HMAC-SHA256(claims)` signed with
`WATCH_LEASE_SECRET` (falling back to `STREAM_TOKEN_SECRET`). Claims bind the
account, the anime and the episode, plus an issue time and expiry. A lease for
one episode cannot pay another, and a client cannot mint its own.

**Accounted seconds, not claimed ones.** Every progress post carries the lease.
The server looks up the session row for that account/anime/episode and credits
the *wall-clock gap* since the last beat:

| Rule | Value | Why |
| --- | --- | --- |
| maximum credit per beat | 45 s | a tab closed for ten minutes pays 45 s, not 600 |
| minimum gap | 1 s | a replayed beat inside the same second credits nothing |
| credit cap per beat | 60 s | whatever the timestamps say |
| lease lifetime | 6 h | long enough for a binge, short enough to expire |

**Unique watch-minutes.** Each credited minute bucket is stored once in
`session.minutes`. A beat that covers an already-credited minute adds no new
entry, so replaying a whole episode's worth of heartbeats cannot inflate the
count — the seconds move, the distinct minutes do not.

**Payout threshold.** An episode pays when accounted seconds reach the greater
of 240 s and half the episode's length *as the server knows it* (from the
catalogue, not from the request body). The client's `duration` is ignored for
payment; it is still stored, because the player resumes from it.

**Idempotent payouts.** `applyAward` refuses a paid decision whose key already
has a paid row for that account, at the single choke point every payout goes
through. The `xp-award` ledger check alone had a race: two requests could both
pass it before either wrote.

**Soft freeze, never a ban.** More than six episode payouts inside an hour sets
`user.trust.frozen_until` for 24 hours. Payouts stop, the response says
`paused: true`, and the freeze lapses on its own. No account is disabled, no
content is hidden, and nothing is deleted.

## What a client sees

| Situation | Response |
| --- | --- |
| no lease / forged lease | `{ xp: 0, verified: false, accounted_secs: 0 }` — progress still saves |
| lease, not enough time yet | `{ xp: 0, verified: true, accounted_secs: 41.2, ready: false }` |
| lease, threshold reached, first payout | `{ xp: 10, verified: true, accounted_secs: 738.4 }` |
| already paid | `{ xp: 0, verified: true }`, ledger line "Episode already paid" |
| frozen | `{ xp: 0, verified: true, paused: true }` |

The refusals are written to the XP history with amount 0, so a member can see
why a payout did not happen instead of guessing.

## Verified against the live server

- Progress without a lease: `xp 0, verified false`.
- Forged lease signature: `xp 0, verified false`.
- Real lease, one beat: `accounted_secs 33.9` after 35 s of wall clock,
  `ready false`.
- A heartbeat loop that ran the full threshold paid the episode once and then
  refused the rest with "Episode already paid".

Unit coverage: `tests/watch-guard.test.ts` (16 cases) — tampering, expiry,
replay, long gaps, minute uniqueness, threshold arithmetic, freeze lapse,
concurrent sessions.

## One episode at a time

Wall-clock accounting made a single session honest, and left the cheapest farm
open: six tabs on six episodes, all beating, all accruing. Nothing tied the
credit to a person watching one thing.

`concurrentSession()` answers whether another session for the same account beat
inside `concurrentWindowSecs` (90). A beat that finds one credits nothing,
counts a strike on the asking session, and at `maxConcurrentStrikes` (3) freezes
payouts for the usual 24 hours. Paid sessions and sessions that went quiet are
ignored, so finishing an episode and opening the next one is unaffected.

The watch quest had the same shape of hole from the other side: `watch_3`
counted progress rows, and the progress endpoint saves a row even for a player
that never opened, so three crafted POSTs completed the quest. It now counts
verified watch sessions — rows the guard credited at least
`minAccountedSecs` to, touched today.

## Limits

- The client still chooses *which* second it claims to be on; only the time the
  player is open is provable. That is the honest ceiling without server-side
  playback telemetry.
- A session row is one row per account/anime/episode. The maintenance sweep
  drops abandoned ones (no beat, no payment, older than the lease window), so
  the collection no longer grows without bound.
