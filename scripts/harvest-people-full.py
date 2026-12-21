#!/usr/bin/env python3
"""Rebuild the staff/character/studio membership harvest from AniList.

Two things were wrong with the first pass. It asked for `perPage: 50` on the
nested connections, which AniList silently caps at 25; and it asked for
`sort: RELEVANCE`, which reorders the credits. The reference stores the first
twenty-five rows in AniList's *default* order — its own payload for Akame ga
Kill lists `Hozumi Gouda, Taku Iwasaki, Masahiro Gotou, Makoto Uezu,
John Ledford`, which is exactly what an unsorted `staff(perPage: 25)` returns.
Sorting by relevance pushed a dub producer off the list, so a name the site
shows 517 titles for matched 248 here.

One unsorted page per title is therefore the whole job: 25 staff, 25 cast and
every studio, 426 requests for the catalogue.

Output (data/people-membership.json.gz + .b64) is the compact v2 shape the app
reads: one id table, and each name maps to comma separated hex positions in it.

Kept in Python because the Node rewrite stalled on undici keep-alive against
graphql.anilist.co; urllib answers the same query in 0.1 s.
"""

import gzip
import json
import os
import time
import urllib.error
import urllib.request
from base64 import b64encode

OUT = os.environ.get("OUT", "data/people-membership.json.gz")
PARTIAL = ".tmp/people-full.partial.json"
LIMIT = int(os.environ.get("LIMIT", "0"))  # 0 = every chunk; used for smoke runs
GAP = 0.8  # seconds between requests: 75/min, under AniList's 90/min burst limit

QUERY = """query ($ids: [Int], $page: Int) {
  Page(page: 1, perPage: 50) {
    media(id_in: $ids, type: ANIME) {
      id
      staff(page: $page, perPage: 25) { edges { node { name { full alternative } } } }
      characters(page: $page, perPage: 25) { edges { node { name { full alternative } } } }
      studios { edges { node { name } } }
    }
  }
}"""


def ask(ids, page, attempt=0):
    payload = json.dumps({"query": QUERY, "variables": {"ids": ids, "page": page}}).encode()
    request = urllib.request.Request(
        "https://graphql.anilist.co",
        data=payload,
        headers={"content-type": "application/json", "user-agent": "Mozilla/5.0"},
    )
    try:
        with urllib.request.urlopen(request, timeout=45) as response:
            body = json.loads(response.read().decode())
    except urllib.error.HTTPError as error:
        if error.code in (429, 500, 502, 503, 504) and attempt < 6:
            time.sleep(6 * (attempt + 1))
            return ask(ids, page, attempt + 1)
        raise
    except (urllib.error.URLError, TimeoutError):
        if attempt < 4:
            time.sleep(4 * (attempt + 1))
            return ask(ids, page, attempt + 1)
        raise
    time.sleep(GAP)
    if body.get("errors"):
        return []
    return body["data"]["Page"]["media"]


def main():
    catalogue = json.load(open("data/search-catalog.json", encoding="utf8"))
    ids = sorted({row["anilist_id"] for row in catalogue["anime"] if row.get("anilist_id")})
    chunks = [ids[i : i + 50] for i in range(0, len(ids), 50)]
    if LIMIT:
        chunks = chunks[:LIMIT]

    staff, characters, studios = {}, {}, {}

    def remember(store, name, anime_id):
        if name:
            store.setdefault(name, set()).add(anime_id)

    def absorb(media):
        for entry in media:
            for edge in entry["staff"]["edges"]:
                name = edge["node"]["name"]
                remember(staff, name["full"], entry["id"])
                for alias in name.get("alternative") or []:
                    remember(staff, alias, entry["id"])
            for edge in entry["characters"]["edges"]:
                name = edge["node"]["name"]
                remember(characters, name["full"], entry["id"])
                for alias in name.get("alternative") or []:
                    remember(characters, alias, entry["id"])
            for edge in entry["studios"]["edges"]:
                remember(studios, edge["node"]["name"], entry["id"])

    started = time.time()
    requests = 0
    for done, chunk in enumerate(chunks, 1):
        requests += 1
        absorb(ask(chunk, 1))
        if done % 20 == 0 or done == len(chunks):
            rate = done / (time.time() - started)
            print(
                f"{done}/{len(chunks)} chunks, {requests} requests, staff {len(staff)}, "
                f"characters {len(characters)}, studios {len(studios)}, "
                f"eta {round((len(chunks) - done) / rate / 60)} min",
                flush=True,
            )
            json.dump(
                {
                    "staff": {k: sorted(v) for k, v in staff.items()},
                    "characters": {k: sorted(v) for k, v in characters.items()},
                    "studios": {k: sorted(v) for k, v in studios.items()},
                },
                open(PARTIAL, "w"),
            )

    table = sorted({anime for store in (staff, characters, studios) for anime_ids in store.values() for anime in anime_ids})
    position = {anime: format(index, "x") for index, anime in enumerate(table)}
    encode = lambda store: {name: ",".join(position[a] for a in sorted(v)) for name, v in store.items()}
    payload = {
        "v": 2,
        "ids": table,
        "staff": encode(staff),
        "characters": encode(characters),
        "studios": encode(studios),
    }
    raw = json.dumps(payload, separators=(",", ":")).encode()
    packed = gzip.compress(raw, 9)
    with open(OUT, "wb") as handle:
        handle.write(packed)
    with open(OUT + ".b64", "w") as handle:
        handle.write(b64encode(packed).decode())
    print(
        f"wrote {OUT}: {len(raw)/1e6:.2f} MB raw, {len(packed)/1024:.0f} KB gz, "
        f"{(len(packed)/1024*4/3):.0f} KB b64; {len(staff)} staff, {len(characters)} characters, "
        f"{len(studios)} studios, {len(table)} titles, {requests} requests",
        flush=True,
    )


main()
