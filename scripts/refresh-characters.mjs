/**
 * Builds `data/characters.json.gz` — the cast tab's data, from the same source
 * the reference uses (AniList `Media.characters`), in the same shape its
 * `/api/v1/anime/{id}/characters` answers with.
 *
 * Usage:
 *   node scripts/refresh-characters.mjs               # every title, skip existing
 *   node scripts/refresh-characters.mjs --force        # refetch everything
 *   node scripts/refresh-characters.mjs --only <slug>  # one title
 */
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

const DATA = 'data';
const OUT = `${DATA}/characters.json.gz`;
const QUERY = `query ($id: Int) {
  Media(id: $id, type: ANIME) {
    characters(perPage: 25, sort: [ROLE, RELEVANCE, ID]) {
      edges {
        role
        node { id name { full native } image { large } }
        voiceActors {
          id
          name { full native }
          image { large }
          languageV2
        }
      }
    }
  }
}`;

const args = process.argv.slice(2);
const force = args.includes('--force');
const onlyIndex = args.indexOf('--only');
const only = onlyIndex >= 0 ? args[onlyIndex + 1] : null;

const catalog = JSON.parse(readFileSync(`${DATA}/catalog.json`, 'utf8'));
const titles = catalog.anime ?? catalog;

let store = {};
if (!force) {
	try {
		store = JSON.parse(readFileSync(OUT).toString());
	} catch {
		store = {};
	}
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function anilist(id, attempt = 0) {
	const res = await fetch('https://graphql.anilist.co', {
		method: 'POST',
		headers: { 'content-type': 'application/json', accept: 'application/json' },
		body: JSON.stringify({ query: QUERY, variables: { id } })
	});
	if (res.status === 429 || res.status >= 500) {
		if (attempt >= 4) throw new Error(`anilist ${res.status}`);
		// AniList degrades to 30 requests a minute; a 429 needs a real pause.
		await sleep(res.status === 429 ? 30_000 : 2000 * (attempt + 1));
		return anilist(id, attempt + 1);
	}
	if (!res.ok) throw new Error(`anilist ${res.status}`);
	return res.json();
}

/** Japanese first, then by how many characters that language covers. */
function languageOrder(characters) {
	const counts = new Map();
	for (const c of characters)
		for (const va of c.voice_actors) counts.set(va.language, (counts.get(va.language) ?? 0) + 1);
	const langs = [...counts.entries()]
		.sort((a, b) => (b[0] === 'Japanese') - (a[0] === 'Japanese') || b[1] - a[1])
		.map(([name]) => name);
	return langs;
}

function shape(body) {
	const edges = body?.data?.Media?.characters?.edges ?? [];
	const characters = edges.map((edge) => ({
		id: edge.node.id,
		name: edge.node.name?.full ?? '',
		native_name: edge.node.name?.native ?? undefined,
		image: edge.node.image?.large ?? '',
		role: edge.role,
		voice_actors: (edge.voiceActors ?? [])
			.filter((va) => va?.languageV2)
			.map((va) => ({
				id: va.id,
				name: va.name?.full ?? '',
				native_name: va.name?.native ?? undefined,
				image: va.image?.large ?? '',
				language: va.languageV2
			}))
	}));
	return { characters, languages: languageOrder(characters) };
}

const targets = only ? titles.filter((t) => t.anime_id === only) : titles;
const pending = targets.filter((t) => t.anilist_id && (force || !store[t.anime_id]?.characters?.length));
console.log(`${targets.length} titles, ${pending.length} to fetch`);

let done = 0;
for (const title of pending) {
	try {
		const body = await anilist(title.anilist_id);
		const { characters, languages } = shape(body);
		if (!characters.length) {
			console.warn(`  ${title.anime_id}: no characters`);
		}
		store[title.anime_id] = { characters, languages, fetched_at: new Date().toISOString() };
		done++;
		if (done % 25 === 0) {
			writeFileSync(OUT, gzipSync(Buffer.from(JSON.stringify(store))));
			console.log(`  ${done}/${pending.length}`);
		}
	} catch (error) {
		console.warn(`  ${title.anime_id}: ${error.message}`);
	}
	await sleep(2200);
}

writeFileSync(OUT, gzipSync(Buffer.from(JSON.stringify(store))));
const total = Object.values(store).reduce((n, row) => n + (row.characters?.length ?? 0), 0);
console.log(`wrote ${OUT}: ${Object.keys(store).length} titles, ${total} characters`);
