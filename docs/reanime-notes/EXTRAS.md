# Chess, Watch2Gether, radio, chat, skip markers

Four side-features that carry a surprising amount of the product's character.

## Chess

Routes `/chess`, `/chess/[id]`, `/chess/games`, `/chess/review`.

```
GET  /api/v1/chess/tables        {at, available, blocked, houseCutPercent, stakeMax,
                                  looking, playing, open[], live[], recent[], ladder[],
                                  rankedBlocked, rating{...}, minutes}
GET  /api/v1/chess/queue         {looking, status}
POST /api/v1/chess/queue         join matchmaking
POST /api/v1/chess/queue/leave
GET  /api/v1/chess/games         my games
```

- Three modes from one control: **For Selenite** (`stake`), **Ranked**, **Casual**
  ("Just a game. No Selenite and no rating on it, and anyone signed in can sit
  down.").
- Stakes are winner-takes-pot minus `houseCutPercent`; `stakeMax` caps them. The
  XP ledger shows "Chess stake −7" and "Chess stake returned +7" for a draw or a
  game that never started.
- Matchmaking pairs you with "whoever is nearest your rating"; the rating block
  carries `rating, peak, games, wins, losses, draws, provisional, rank,
  ladderAfter` — a provisional period then a ladder.
- Rules the UI states: "The first move has a 30 second limit.", "You are already
  at a table. Finish there first.", "You are at this table from another device.
  Carry on there."
- In-game: Resign, Accept draw, move list, clocks, "Lost touch with the table.
  Trying again."
- `/chess/review` replays finished games with engine accuracy
  ("Accuracy, as the engine read the game"), storing `fen` per move in `recent[]`.
- Invitations are pushed through the notification channel
  ("${user} challenges you to chess", "Your chess game has started",
  "Someone is asking for your chess table", "Go to the table").

## Watch2Gether

Routes `/watch2gether`, `/watch2gether/[slug]`.

- Lobby lists live rooms with cover, title, episode, host, `status` and
  `scheduledStart`; `POST /api/v1/watch2gether/create` makes one.
- Room chrome: "Synced to host" / "Host away · not synced", host controls, copy
  room link, waiting room, "joined the room" system lines, "Switches playback for
  everyone in the room".
- Voice: Tencent TRTC. "Only the host needs keys. Everyone else clicks the mic
  button and talks." Mic on / mic muted states, plus a `BroadcastChannel` so two
  tabs of the same browser agree on who holds the voice claim.
- Host authorisation for the sync socket: `GET /api/v1/watch2gether/{slug}/host-grant`.
- Watching in a party still pays episode XP (the level guide says so explicitly).

## Radio

```
GET  /api/v1/radio/catalog?q=      {enabled, results[]}
POST /api/v1/radio/request         request a song
POST /api/v1/radio/skip            skip
POST /api/v1/radio/voteskip        vote to skip
POST /api/v1/radio/token           playback token
GET  /api/v1/mod/radio/skips?offset=   moderator skip log
```

Shared station in the dock: "Now playing", "Request a song below to start the
station.", vote-to-skip with "You voted" / "Remove vote", an Auto Skip toggle and
a skip log. `enabled: false` is a legitimate state and the dock hides the panel.

## Chat

The global chat lives in a dock, not a page, and is the busiest surface on the
site (136k online at peak in our capture).

- Composer features, all visible in the string table: emoji reactions with a
  whitelist ("Flags are not reactions here", "That emoji is not allowed as a
  reaction"), GIF search, image links, **5-minute polls** ("Start a 5-minute
  poll", "Poll · final", "Sign in to vote"), sharing an anime card, sharing the
  currently playing radio song, "Narrate an action", spoiler tags
  ("Spoiler, click to reveal"), replies with a quoted parent.
- Failure copy is explicit: "Slow down", "You cannot post right now",
  "Connection lost", "Chat is not available right now", "Sign in to chat".
- Rules are shown in a modal with an "I agree" gate the first time, and the
  reaction slots are user-configurable ("Tap a slot, then pick what goes there.
  Kept on this device.") with a "Reset to defaults".
- Moderation runs inline: delete, ban, time out, and the automod warns in-channel.

## Skip markers

`skipIntro` / `skipOutro` are user settings; detection is per episode and the
mod panel can inspect it ("Could not load the skip log"). Copy: "Automatically
skip intro sequences when detected." / "…outro/ending sequences…", with
"Enable Auto Skip" and "Skip Intro" / "Skip Outro" buttons on the player.

## Seasonal theme

A Christmas mode toggles a full skin: `project_r_xmas_theme` in localStorage,
`xmasTheme` in the SSR layout payload, strings "Christmas look", "Christmas look
is on. Open its options", plus a snow overlay component (`XmasSnow`) and a
switch overlay (`XmasSwitchOverlay`).
