# Auth, sessions and error contract

## Endpoints

```
POST /api/v1/auth/signup
POST /api/v1/auth/login
POST /api/v1/auth/logout
POST /api/v1/auth/forgot-password
POST /api/v1/auth/reset-password
POST /api/v1/auth/verify-email/request
POST /api/v1/auth/verify-email/confirm
POST /api/v1/user/password
POST /api/v1/user/email
```

## Login

The field is **`identifier`**, not `email` — it accepts an email or a username:

```json
POST /api/v1/auth/login
{"identifier":"<email or username>","password":"<password>"}
```

Success `200`:

```json
{"message":"Logged in successfully",
 "user_id":"…","session_id":"…","role":"User",
 "token":"…","private_key":"…"}
```

`private_key` is a per-account 40-hex secret returned at login and never on any
other endpoint. Treat it as part of the session material: it is not used for the
websocket ticket (that comes from `/user/ws-ticket`) and it is not the cookie.

The session itself is a `HttpOnly; Secure; SameSite=Lax` cookie named
`project_r_token`, valid about a year. The client also keeps the token in memory
for `Authorization: Bearer …` calls (the ws-ticket helper supports both), while
`localStorage.project_r_auth` stores the literal string `"httpOnly"` in place of
the token.

Failures:

| Case | Status | Body |
|---|---|---|
| missing field | 400 | `{"error":"Identifier and password are required"}` |
| wrong password | 401 | `{"error":"Invalid credentials"}` |
| malformed JSON | 400 | `{"error":"Invalid input data"}` |
| no/expired cookie on a protected route | 401 | `{"error":"Missing or invalid token"}` |
| authenticated but not allowed (e.g. verification gate) | 401 | `{"error":"Unauthorized Access"}` |
| unknown API path | 401 | `{"error":"Unauthorized Access"}` — the auth middleware answers before routing does |

Note the two different 401 bodies: the middleware's `Missing or invalid token`
versus a handler's `Unauthorized Access`. An unknown `/api/v1/...` path does not
return 404, so probing for endpoints by status code is unreliable — 401 means
"not found *or* not allowed".

## Password reset

`POST /api/v1/auth/forgot-password {"identifier":"…"}` answers
`200 {"message":"Reset code sent to your email."}` for both a real and an unknown
address — no user enumeration. It is a **code**, not a magic link: the UI strings
are "Reset code sent!" and "Reset Password", and `/auth/reset-password` takes the
code with the new password.

Password policy surfaces in copy: "Password must be at least 8 characters.",
"Passwords do not match". Changing a password signs the account out everywhere
("Password reset for @<user>. They have been signed out everywhere.").

## Email verification gate

`/api/v1/site/config` publishes which surfaces require a verified address:

```json
{"email_verification_enabled": true,
 "require_verified_email_chat": true,
 "require_verified_email_community": true,
 "require_verified_email_episode_comments": true}
```

With `emailVerified: false` the full notification feed returned 401 while
`/notifications/friends` returned 200, and the profile page shows the
"Unverified" chip. `POST /api/v1/auth/verify-email/request` sends the mail,
`…/confirm` takes the token. Changing the email re-arms it: "Email updated.
Verify your new address to finish."

## Error contract, in general

- Every failure is `{"error": "<sentence>"}` with a 4xx status; there is no
  `{code, message, details}` envelope and no error ids.
- Success bodies vary: most carry `success: true`, some carry only their data
  (`/api/v1/requests/` returns a bare array), some carry `message` instead.
- Validation is server-side only where it matters: the client blocks on the same
  rules (8-character password, 4 MB banner, 20-character comment) but the server
  repeats them.
- Nothing leaks internals: no stack traces, no SQL, no ids of other users in
  errors.

## Role gates

`role` is `User`, `Moderator`, `SuperMod` or `Admin`. `/api/v1/mod/*` answers 403
for a normal account; the admin-only support tree is `/api/v1/support/admin/*`.
The client ships the whole mod panel regardless and hides it by role.
