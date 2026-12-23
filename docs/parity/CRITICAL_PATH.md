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
