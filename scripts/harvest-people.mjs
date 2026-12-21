// Builds data/people-membership.json.gz: which catalogue titles credit a staff
// member, voice a character and belong to a studio, taken from AniList (the same
// source the reference's own payloads are shaped by). The captured detail
// snapshot only covers a few hundred titles, which made the Staff/Character/
// Studio search filters match a fraction of what the reference matches.
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const LIMIT = Number(process.argv[2] ?? 6000);
const OUT = 'data/people-membership.json.gz';

const catalogue = JSON.parse(
        existsSync('data/search-catalog.json')
                ? readFileSync('data/search-catalog.json', 'utf8')
                : gunzipSync(readFileSync('data/search-catalog.json.gz')).toString('utf8')
);

const rows = catalogue.anime
        .filter((row) => row.anilist_id)
        .sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0))
        .slice(0, LIMIT);

const QUERY = `
query ($ids: [Int]) {
  Page(page: 1, perPage: 50) {
    media(id_in: $ids, type: ANIME) {
      id
      studios(isMain: false) { edges { node { name } } }
      staff(perPage: 50, sort: RELEVANCE) { edges { node { name { full } } } }
      characters(perPage: 20, sort: ROLE) { edges { node { name { full } } } }
    }
  }
}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function ask(ids, attempt = 0) {
        const res = await fetch('https://graphql.anilist.co', {
                method: 'POST',
                headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' },
                body: JSON.stringify({ query: QUERY, variables: { ids } })
        });
        if (res.status === 429 && attempt < 5) {
                await sleep(5000 * (attempt + 1));
                return ask(ids, attempt + 1);
        }
        if (!res.ok) throw new Error(`${res.status} for ${ids.length} ids`);
        const body = await res.json();
        if (body.errors) {
                await sleep(2000);
                return [];
        }
        return body.data.Page.media;
}

const staff = {};
const characters = {};
const studios = {};
const push = (map, name, id) => {
        if (!name) return;
        (map[name] ??= []).push(id);
};

const ids = rows.map((row) => row.anilist_id);
const chunks = [];
for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));

let done = 0;
const worker = async () => {
        while (chunks.length) {
                const chunk = chunks.shift();
                const media = await ask(chunk).catch((err) => {
                        console.error('chunk failed', err.message);
                        return [];
                });
                for (const entry of media) {
                        for (const edge of entry.studios?.edges ?? []) push(studios, edge.node.name, entry.id);
                        for (const edge of entry.staff?.edges ?? []) push(staff, edge.node.name.full, entry.id);
                        for (const edge of entry.characters?.edges ?? []) push(characters, edge.node.name.full, entry.id);
                }
                done += 1;
                if (done % 10 === 0) console.log(`batch ${done}/${Math.ceil(ids.length / 50)}`);
                await sleep(400);
        }
};
await Promise.all([worker(), worker(), worker()]);

const payload = { source: 'anilist', limit: LIMIT, staff, characters, studios };
writeFileSync(OUT, gzipSync(Buffer.from(JSON.stringify(payload))));
console.log(
        'wrote', OUT,
        '| staff names', Object.keys(staff).length,
        '| characters', Object.keys(characters).length,
        '| studios', Object.keys(studios).length
);
