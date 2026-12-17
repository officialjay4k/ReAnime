# Shop, cosmetics and drops

`GET /api/v1/shop` is the single payload the shop page renders from.

```json
{
  "success": true,
  "wallet": {"aura": 9, "spent": 0, "available": 9},
  "owned": [], "claims": [],
  "equipped": {"frame": "", "nameplate": "", "profile_effect": ""},
  "categories": [
    {"type": "frame", "seasonId": "christmas-2026", "name": "Christmas 2026",
     "description": "…", "badge": "Shop", "items": [
       {"type":"frame","id":"aurora_ice_fox","name":"Aurora Ice Fox",
        "description":"…","price":100,"rarity":"mythic","claims":246,
        "seasonId":"christmas-2026"}]}
  ],
  "seasons": [
    {"id":"december-2026","name":"December Drop","type":"reward",
     "description":"…","startsAt":"2026-12-01T00:00:00Z",
     "endsAt":"2027-01-01T00:00:00Z","perUserLimit":0,"status":"live","claimed":0}
  ],
  "streak": {"eligible": false, "days": 0, "current": 0, "lost": 3,
             "lostOn": "2026-08-24", "reason": "expired", "note": "…"},
  "now": "2026-12-17T22:08:28Z",
  "nextChange": "2027-01-01T00:00:00Z"
}
```

## Categories observed (65 items live)

| Category | Type | Items | Prices |
|---|---|---|---|
| Christmas 2026 | `frame` | 16 | 90–100 |
| Nameplates | `nameplate` | 25 | 25–200 |
| Profile Effects | `profile_effect` | 24 | 125–200 |
| Boosts | `boost` | 1 | 350 |

Rarity bands and the price points that go with them: `common` 25, `rare` 50,
`legendary` 75–125, `mythic` 90–200. The UI prints the price above the name, the
rarity as an uppercase word, and the claim count (`claims`) as social proof.
Boosts are the one consumable-looking item (350), everything else is a permanent
cosmetic.

## Seasons (drops)

`type` is `frame`, `nameplate`, `profile_effect` or `reward`. A `reward` season is
real-world stock (Discord Nitro, Netflix, Steam) where `perUserLimit` caps claims
per member and stock is what you see. `status` is `live`, `upcoming` or `closed`;
`startsAt`/`endsAt` drive the countdown clock on the page, which counts to the
close while live and to the open while upcoming. `nextChange` is when the shop
next re-renders its clocks.

Claimed items stay yours after a drop closes; unclaimed stock disappears with it.
Staff deliver reward codes by hand and the claim shows under "Your claims".

## Cosmetics surfaces

| Endpoint | Shape |
|---|---|
| `GET /api/v1/frames` | `{success, categories:[{name, description, badge, frames:[{id,name,description,…}]}]}` — 47 categories, from Discord packs to seasonal sets (Gothica, Night Terrors, Tarot, Jujutsu Kaisen, Arcane, Spooky Night, The Vault, VALORANT, Cyberpunk, …) |
| `GET /api/v1/nameplates` | `{success, nameplates:[{id,name,description,price,rarity}]}` — 25 items |
| `GET /api/v1/profile-effects` | `{success, effects:[{id,name,description,price,rarity}]}` — 24 items |

Equipped values are plain ids on the user record (`avatarFrame`, `nameplate`,
`profileEffect`, `profileEffectOptions`), which is why the same ids appear in
chat messages and comment rows.

## Buying

```
POST /api/v1/user/shop/claim     {type, id}
POST /api/v1/shop/claim          (legacy alias)
```

The claim is atomic against `wallet.available`. There is no refund path in the
client; the guide states spending never touches aura or leaderboard position,
which is why `wallet` carries `aura`, `spent` and `available` separately.

## Streak item

The `streak` block in the shop payload is the streak-freeze style item: `eligible`,
`days`, `current`, `lost`, `lostOn`, `reason` (`expired`), and a human `note`
("That streak was lost more than 2 days ago."). It is rendered inside the shop,
not the XP page.
