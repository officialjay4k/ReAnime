# Abuse limits

Rate limiting used to cover five auth endpoints and nothing else: a member
could post, message, react or open parties as fast as a loop could send. This
adds a policy table in front of the API router.

## How it works

`dispatch()` in `src/lib/server/api.ts` asks `policyFor(method, path)` before it
looks up a handler. A match consumes a token from a sliding window and, when the
window is full, answers `429` without touching the database:

```
HTTP/1.1 429 Too Many Requests
Retry-After: 37
X-RateLimit-Limit: 6
X-RateLimit-Remaining: 0
X-RateLimit-Reset: 37
X-RateLimit-Scope: post

{ "success": false, "message": "Too many requests. Try again in 37s.", "retry_after": 37 }
```

## Who a limit counts against

| `per` | Identity | Why |
| --- | --- | --- |
| `user` | session account, falling back to address | a second account does not buy a second allowance on the same address |
| `ip` | `cf-connecting-ip`, else `x-forwarded-for` when `TRUST_PROXY=1`, else `x-real-ip` | reads have no account to count |

`cf-connecting-ip` is set by Cloudflare and cannot be forged through it. A raw
`x-forwarded-for` can be, which is why it is ignored unless `TRUST_PROXY=1` says
a proxy we run is in front of the server.

## The policies

| Scope | Method + path | Limit | Window | Per |
| --- | --- | --- | --- | --- |
| post | `POST /community/posts` | 6 | 10 min | user |
| comment | `POST /anime/comment` | 12 | 10 min | user |
| vote | `POST /community/posts/:id/vote`, `POST /community/comments/:id/vote`, `POST /anime/comment/like` | 60 | 1 min | user |
| chat | `POST /chat/send` | 20 | 1 min | user |
| chat-react | `POST /chat/react` | 60 | 1 min | user |
| message | `POST /messages/send` | 30 | 1 min | user |
| friend-add | `POST /friends/add` | 20 | 10 min | user |
| friend-block | `POST /friends/block` | 30 | 10 min | user |
| party-create | `POST /watch2gether/create` | 6 | 10 min | user |
| chess-open | `POST /chess/tables` | 10 | 10 min | user |
| daily | `POST /card/claim` | 5 | 10 min | user |
| quest | `POST /quests/claim` | 20 | 10 min | user |
| invite | `POST /invites/claim` | 10 | 10 min | user |
| request | `POST /requests/:id` | 20 | 10 min | user |
| ticket | `POST /support/tickets` | 3 | 1 h | user |
| lease | `POST /watch/lease` | 60 | 10 min | user |
| progress | `POST /watch/progress` | 120 | 10 min | user |
| search | `GET /search` | 120 | 1 min | ip |
| admin-import | `POST /admin/import` | 5 | 10 min | user |

Reads are otherwise unlimited: browsing must never be throttled. Auth endpoints
keep their own inline limits (login 10/15 min, signup 5/h, resend 3/h, forgot
5/h) because they need to answer before a session exists.

## What this is not

The buckets live in the process, so they are per instance. Cloudflare's rate
limiting is the cross-instance layer; this keeps one hot instance honest and
gives the client a `Retry-After` it can honour. Nothing is banned, nothing is
deleted, and a limit lapsing is automatic.

## Verified

- `tests/ratelimit.test.ts` (9 cases): window arithmetic, refusal payload,
  key isolation, window expiry, policy matching by method and path, and the
  address precedence including the spoofable `x-forwarded-for`.
- Live: eight `POST /api/v1/community/posts` calls from one account on one
  address — the seventh and eighth answer `429` with `Retry-After` and the
  scope header, and no post is created by them.
