# Profile pictures

## Where the picture lives

`user.pfp` holds either an `https://` link or a `data:image/…;base64` payload
(capped at 400 KB), written by `POST /api/v1/user/avatar`. Nothing generates a
picture at signup, so an account that never uploads one has `pfp: ''` — which is
exactly what the public shapes return, and why the leaderboard and profile
payloads look "empty" for most members on the live site. The data is not lost:
`pfp` is stored and served; there simply is no picture.

## Two fields, two jobs

* `pfp` — the stored value, untouched. Empty means "never set one", which the
  account screens use to decide whether to offer a reset.
* `avatar` — always renderable. `avatarOf()` swaps in `/rover.jpg` (the mascot)
  when `pfp` is blank, and every payload that exists to be drawn uses it:
  `author_avatar` (posts, comments, news, threads), `avatar` (leaderboard podium
  and rows, live-comment strip, chess seats, watch2gether hosts), plus
  `publicUser.avatar` for profiles.

## The renderers

`Avatar.svelte` takes `src`, falls back to `DEFAULT_AVATAR`, and only shows the
initial if the mascot itself fails to load. Raw `<img>` sites all use
`src={… || '/rover.jpg'}`. Before this pass the community, home feed, anime
detail, news, chess and watch2gether surfaces guarded their `<img>` with
`{#if author_avatar}` and rendered *nothing* in the common case, while the
leaderboard and community top-members drew an empty `src` (a broken-image icon).

## Regression cover

`tests/avatar.test.ts` pins `avatarOf` (null, undefined, blank, whitespace,
real) and asserts `publicUser`/`selfUser` keep `pfp` raw while `avatar`
resolves. Live-checked locally with two throwaway accounts (one uploaded a PNG,
one did not): leaderboard, community feed, thread, profile and episode comments
all render an image, and the API answers `/rover.jpg` for the account without
one.

## Social surfaces

The face is resolved on read, so an old message or notification shows the
picture the person has today.

- `GET /chat/messages` maps every stored row through `avatarOf` and the dock
  draws it over the initial (the initial is the failure state).
- `GET /notifications` answers `avatar`, `cover_image` and `is_person`; people
  get a circular slot, episodes keep the 2:3 poster.
- `GET /friends/requests` carries the requester's `pfp`; the tab needed a
  loader fix first — it was reading a key the endpoint never sent, so requests
  had never rendered at all.
- `POST /friends/accept` lets the asked member accept (previously the button
  replayed `add`), and `add` is one row per pair.
- `GET /messages/thread` returns the peer object, so a deep-linked thread shows
  the face without waiting for the conversation list.
- `GET /admin/users` carries `avatar` for the member table.
