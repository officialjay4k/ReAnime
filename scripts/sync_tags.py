"""Fetch AniList tags for the catalogue rows the site resolves locally.

Detail pages for titles without a captured payload are built from
`search-catalog.json`, which carries no tags. The reference always has them
(its own payloads are AniList-shaped), so the top of the catalogue is fetched
here once and read back by anilist id.
"""

import json
import subprocess
import time

QUERY = """
query ($ids: [Int]) {
  Page(page: 1, perPage: 50) {
    media(id_in: $ids, type: ANIME) {
      id
      tags { id name description category rank isGeneralSpoiler isMediaSpoiler isAdult }
    }
  }
}
"""

TOP_N = 2000


def anilist(ids):
    body = json.dumps({"query": QUERY, "variables": {"ids": ids}})
    out = subprocess.run(
        ["curl", "-s", "--max-time", "90", "-H", "content-type: application/json",
         "-H", "user-agent: Mozilla/5.0", "-d", body, "https://graphql.anilist.co"],
        capture_output=True, text=True).stdout
    data = json.loads(out)
    if "errors" in data:
        print("  anilist error:", data["errors"], flush=True)
        return []
    return data["data"]["Page"]["media"]


def main():
    rows = json.load(open("data/search-catalog.json"))["anime"]
    ranked = sorted((r for r in rows if r.get("anilist_id")), key=lambda r: -(r.get("popularity") or 0))
    ids = []
    for row in ranked[:TOP_N]:
        value = int(row["anilist_id"])
        if value not in ids:
            ids.append(value)
    print(f"{len(rows)} rows, fetching {len(ids)} titles", flush=True)

    tags = {}
    for start in range(0, len(ids), 50):
        for media in anilist(ids[start:start + 50]):
            if media.get("tags"):
                tags[str(media["id"])] = media["tags"]
        print(f"  {min(start + 50, len(ids))}/{len(ids)} ({len(tags)} with tags)", flush=True)
        time.sleep(2.4)

    json.dump(tags, open("data/tags.json", "w"), ensure_ascii=False, sort_keys=True, separators=(",", ":"))
    print(f"wrote {len(tags)} entries")


if __name__ == "__main__":
    main()
