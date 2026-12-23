# Critical path check — live ch.4kun.top, 2026-12-16

Screenshots beside this file: `critical-*.png`.

## AUTH — works end to end

- `GET /api/v1/auth/human` → `{challenge, difficulty: 3}`; the SHA-256 proof of work
  solved client-side and `POST`ed back → `{token}` (200).
- `POST /api/v1/auth/signup` with that token → **200**
  `{message:"Account created", token, user_id, role:"User"}` and a
  `project_r_token` cookie. A throwaway domain is correctly refused with
  `{"message":"Use an address that can receive mail","reason":"throwaway-email"}`.
- `POST /api/v1/auth/login` → **200** `{message:"Logged in successfully", token}`,
  and the browser jar then holds
  `project_r_token` (HttpOnly, Secure, SameSite=Lax, path `/`).
- `GET /api/v1/user` in the same page context → **200**
  `{success:true, session:{sessionId,userId}, user:{id,username,…}}`, i.e. the
  session is live after a UI sign-in (dialog closes, header `Sign in` disappears).
- Test account used for the evidence: `demofah2` (created through the public
  signup path; password not recorded here).

## Core pages

| Page | Result |
|---|---|
| `/user/demofah2` | 200, nickname rendered, `Sign in` gone (signed-in view) |
| `/@demofah2` | 200, same profile content |
| `/community` | 200, "COMMUNITY HUB" heading, composer, signed-in user shown (`? demofah2`) |
| global chat | opens from the bottom bar, composer enabled and focused-able when signed in |
| home | no `Testing notice` text anywhere |

## Not yet evidenced

`ug000010` preview recommendations, `ug000011` community post edit/delete, and
`ug000004` continue-watching popup were not captured: the Playwright probes for
them timed out on the card-hover and post-submit steps, so nothing is claimed
for those three here.

## Signed-in pass (cookie injected from `/api/v1/auth/login`)

| Probe | Result |
|---|---|
| `/community` while signed in | `1 ONLINE`, own name present in the hub |
| `/settings` while signed in | 0 `.settings-lock` cards, 7 real sections render |
| `/home` hover | the only preview node is `gc-who-preview` (the chat user card), not an anime preview |
| `/home` continue-watching | no `Continue watching` text or `[class*="continue"]` node on the signed-in home |

So `ug000018` is now proven in both states (guest: 4 locks; member: 7 sections).
`ug000010` (preview recommendations), `ug000011` (post edit/delete) and
`ug000004` (continue-watching popup) remain **unevidenced** — the hover hit a chat
tooltip, the community pass had no post of its own to edit, and nothing on the
signed-in home mentions continue-watching. They need targeted probes next, not a
tick.

## ug000011 follow-up — no composer to post from

Signed in as `demofah2`, `/community` at 1440: `textarea.fill()` times out
(8 s, zero matching elements), so the hub exposes **no post composer**. With no
way to author a post there is nothing of the member's own to edit or delete, and
the earlier count agrees (`editBtns: 0`, `delBtns: 0`). The online counter is
real (`1 ONLINE`), but edit/delete on community posts is **not reachable** and
therefore not verified — this is a missing UI, not a passing test.

## Round 3 probes (signed in as `demofah2`)

- **Composer exists but is not a bare textarea.** `/community` has exactly one
  `textarea` behind a row button whose label reads `? demofah2 Create a post…`.
  Clicking it by role name timed out; it needs a text/`has-text` locator. So
  posting is reachable, but create→edit→delete is still **unproven**.
- **Preview:** hovering a poster exposes a `min-w-[260px]` node that turns out to
  be the search palette (`display:flex`, text `Search anime… ⌘ S`), and
  `hasPlay:false`. No anime preview panel was observed → **ug000010 unproven**.
- **Resume:** on a real detail page
  (`/anime/…-season-3-4gk322`) the body has 2 `/watch` links but no
  `continue watching` / `resume` text → the continue-watching entry point is not
  on the detail page either → **ug000004 unproven**.

## ug000003 profile — reanime has no 3D/flip; depth is layered blur

Probed reanime signed in (owner account) at **1366x679**, `docs/parity/ref-at-J5rdyn-1366.png`:

- `/@J5rdyn` is the real profile route; **`/user/J5rdyn` is a 404 on reanime**
  ("We couldn't find the page you're looking for").
- A full-document scan of every element >= 8x8 px found **zero** `matrix3d`,
  zero non-`flat` `transform-style`, zero non-`visible` `backface-visibility`
  and zero non-`none` `perspective`. The only transforms are nav chrome
  (`matrix(0.6,...)`), nothing on the profile.
- The perceived depth comes from the cover stack: `cover-canvas` with three
  blurred gradient blobs (`blur(90px)`, `blur(100px)`, `blur(64px)`),
  `cover-micro-grid`, `cover-vignette`, and `banner-glass-top` /
  `banner-glass-bottom`. Cover height 383 px, avatar 144 px at y=304.
- Our `/@J5rdyn` renders the **same class stack with the same metrics**
  (`cover-canvas` 383x1356, glass banners 128/383, avatar 144 at y=304, stats
  at y=397): `docs/parity/ours-at-J5rdyn-1366.png`.
- Name colour difference is the tier system, not a bug: reanime at LV 23 uses
  `tier-trophy-silver` (slate glow `#94a3b8`), ours at LV 1 uses
  `tier-trophy-basic` (lime). Both tiers are the vendored rules.
- Fixed: crest badge width 44 -> **38 px** to match the reference badge box.

## ug000010 recommendations — similarity scoring

`/api/v1/anime/:slug/recommendations` keeps AniList's own recommendation graph
first, then tops up from the local catalogue. The top-up used to be
"any shared genre, then popularity". It now scores candidates with
`similarityScore = 2 x shared genres + 3 if formally related`, tie-breaking on
popularity. Studio and artwork contribute **nothing** — that is asserted by
`tests/recommend-similarity.test.ts` (3 cases).

Ref behaviour check: reanime poster cards carry `group block hover:-translate-y-1`
and no hover preview panel exists (the only `min-w-[260px]` node is the search
palette; the other floating card is `gc-who-preview`, a chat user card). So the
"preview" surface is the recommendation rail, not a hover card.
