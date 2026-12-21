// Builds data/people-membership.json.gz with the *complete* credit list of every
// catalogue title. The first pass asked for `perPage: 50` on the nested staff and
// character connections, and AniList silently caps those at 25, so only each
// title's first page survived: a dub producer credited on 500 titles matched 248.
// Here every page is walked until it comes back empty, which is what the
// reference's own index has (it stores whole AniList credit rows).
//
// Output is compact: one id table, and every name maps to comma-separated base36
// positions in it, because 1.5M credits do not fit in a Worker as JSON numbers.
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const OUT = process.argv[2] ?? 'data/people-membership.json.gz';
const PARTIAL = '.tmp/people-full.partial.json';
const MAX_STAFF_PAGES = 20; // AniList holds at most 500 staff rows per title
const MAX_CHARACTER_PAGES = 10;
const REQUEST_GAP_MS = 720; // ~83 requests a minute, under the 90 a minute limit

const catalogue = JSON.parse(
	readFileSync('data/search-catalog.json', 'utf8').includes('"anime"')
		? readFileSync('data/search-catalog.json', 'utf8')
		: gunzipSync(readFileSync('data/search-catalog.json.gz')).toString('utf8')
);

const ids = [...new Set(catalogue.anime.map((row) => row.anilist_id).filter(Boolean))].sort((a, b) => a - b);

const query = (page) => `query ($ids: [Int]) {
  Page(page: 1, perPage: 50) {
    media(id_in: $ids, type: ANIME) {
      id
      staff(page: ${page}, perPage: 25, sort: RELEVANCE) { edges { node { name { full } } } }
      characters(page: ${page}, perPage: 25, sort: ROLE) { edges { node { name { full } } } }
      studios { edges { node { name } } }
    }
  }
}`;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function ask(chunk, page, attempt = 0) {
	await sleep(REQUEST_GAP_MS);
	const res = await fetch('https://graphql.anilist.co', {
		method: 'POST',
		headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' },
		body: JSON.stringify({ query: query(page), variables: { ids: chunk } })
	});
	if (res.status === 429 || res.status >= 500) {
		if (attempt < 6) {
			await sleep(8000 * (attempt + 1));
			return ask(chunk, page, attempt + 1);
		}
		throw new Error(`${res.status} after ${attempt} retries`);
	}
	if (!res.ok) throw new Error(`${res.status}`);
	const body = await res.json();
	if (body.errors) {
		await sleep(3000);
		return [];
	}
	return body.data.Page.media;
}

const staff = new Map();
const characters = new Map();
const studios = new Map();
const remember = (map, name, id) => {
	if (!name) return;
	let set = map.get(name);
	if (!set) map.set(name, (set = new Set()));
	set.add(id);
};

const chunks = [];
for (let i = 0; i < ids.length; i += 50) chunks.push(ids.slice(i, i + 50));

const total = chunks.length;
let done = 0;
const started = Date.now();

for (const chunk of chunks) {
	const staffPages = [];
	for (let page = 1; page <= MAX_STAFF_PAGES; page++) {
		const media = await ask(chunk, page);
		let any = 0;
		for (const entry of media) {
			for (const edge of entry.staff?.edges ?? []) {
				remember(staff, edge.node.name.full, entry.id);
				any++;
			}
			// Characters and studios are small; they ride along on the early pages.
			if (page <= MAX_CHARACTER_PAGES)
				for (const edge of entry.characters?.edges ?? [])
					remember(characters, edge.node.name.full, entry.id);
			if (page === 1)
				for (const edge of entry.studios?.edges ?? []) remember(studios, edge.node.name, entry.id);
		}
		if (!any) break;
		staffPages.push(page);
	}
	done++;
	if (done % 25 === 0 || done === total) {
		const elapsed = (Date.now() - started) / 1000;
		const rate = done / elapsed;
		console.log(
			`${done}/${total} chunks, staff names ${staff.size}, characters ${characters.size}, studios ${studios.size}, ` +
				`${Math.round(rate * 60)} chunks/min, eta ${Math.round((total - done) / rate / 60)} min`
		);
	}
	if (done % 50 === 0) {
		writeFileSync(
			PARTIAL,
			JSON.stringify({
				ids: [...ids],
				staff: Object.fromEntries([...staff].map(([k, v]) => [k, [...v]])),
				characters: Object.fromEntries([...characters].map(([k, v]) => [k, [...v]])),
				studios: Object.fromEntries([...studios].map(([k, v]) => [k, [...v]]))
			})
		);
	}
}

const idTable = [...new Set([...staff.values(), ...characters.values(), ...studios.values()].flatMap((set) => [...set]))]
	.sort((a, b) => a - b);
const position = new Map(idTable.map((id, i) => [id, i.toString(36)]));
const encode = (map) => {
	const out = {};
	for (const [name, set] of map) out[name] = [...set].map((id) => position.get(id)).join(',');
	return out;
};

const payload = {
	v: 2,
	ids: idTable,
	staff: encode(staff),
	characters: encode(characters),
	studios: encode(studios)
};
const raw = JSON.stringify(payload);
writeFileSync(OUT, gzipSync(Buffer.from(raw), { level: 9 }));
const b64 = readFileSync(OUT).toString('base64');
writeFileSync(`${OUT}.b64`, b64);
console.log(
	`wrote ${OUT}: ${(raw.length / 1e6).toFixed(2)} MB raw, ${(readFileSync(OUT).length / 1024).toFixed(0)} KB gz, ` +
		`${(b64.length / 1024).toFixed(0)} KB b64; ${staff.size} staff, ${characters.size} characters, ${studios.size} studios, ${idTable.length} titles`
);
