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
