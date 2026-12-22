/**
 * Pulls the metadata a synthesised preview page needs — synopsis, studios and the
 * ids of its relation rail — for every catalogue title we hold no mirrored payload
 * for. AniList answers the Worker with "you have been manually blocked", so this runs
 * from the build side and the result ships as a snapshot.
 *
 *   node scripts/build-anilist-extras.mjs [limit]
 */
import { gzipSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

const LIMIT = Number(process.argv[2] || 0);
const catalogue = JSON.parse(readFileSync('data/search-catalog.json', 'utf8')).anime;
const { gunzipSync } = await import('node:zlib');
const mirrored = new Set(
	Object.keys(JSON.parse(gunzipSync(readFileSync('data/anime-detail.json.gz')).toString('utf8')))
);

const pending = catalogue
	.filter((row) => row.anilist_id && !mirrored.has(row.anime_id))
	.sort((a, b) => (b.popularity ?? 0) - (a.popularity ?? 0));
const queue = LIMIT ? pending.slice(0, LIMIT) : pending;
console.log(`catalogue ${catalogue.length}, mirrored ${mirrored.size}, fetching ${queue.length}`);

const QUERY = `query($ids:[Int]){Page(perPage:50){media(id_in:$ids,type:ANIME){
	id description(asHtml:false)
	studios{edges{node{name}}}
	relations{edges{node{id}}}

	tags{name rank isMediaSpoiler}
}}}`;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const out = {};
let done = 0;

for (let i = 0; i < queue.length; i += 50) {
	const ids = queue.slice(i, i + 50).map((row) => Number(row.anilist_id));
	for (let attempt = 0; attempt < 4; attempt++) {
		try {
			const res = await fetch('https://graphql.anilist.co', {
				method: 'POST',
				headers: { 'content-type': 'application/json', accept: 'application/json' },
				body: JSON.stringify({ query: QUERY, variables: { ids } }),
				signal: AbortSignal.timeout(20000)
			});
			if (res.status === 429) {
				const wait = Number(res.headers.get('retry-after') ?? 30);
				console.log(`429, waiting ${wait}s`);
				await sleep(wait * 1000);
				continue;
			}
			if (!res.ok) throw new Error(`status ${res.status}`);
			const body = await res.json();
			for (const media of body?.data?.Page?.media ?? []) {
				const row = queue.find((r) => Number(r.anilist_id) === Number(media.id));
				if (!row) continue;
				out[row.anime_id] = {
					description: String(media.description ?? '')
						.replace(/<br\s*\/?>/gi, '\n')
						.replace(/<[^>]+>/g, '')
						.replace(/\n{3,}/g, '\n\n')
						.trim(),
					studios: (media.studios?.edges ?? []).map((e) => e?.node?.name).filter(Boolean),
					relations: (media.relations?.edges ?? [])
						.map((e) => Number(e?.node?.id))
						.filter((n) => Number.isFinite(n) && n > 0)
						.slice(0, 30),

					tags: (media.tags ?? [])

						.filter((t) => t?.name && !t?.isMediaSpoiler)

						.map((t) => [String(t.name), Number(t.rank) || 0])

						.sort((a, b) => b[1] - a[1])

						.slice(0, 20)
				};
				done++;
			}
			break;
		} catch (error) {
			console.log(`batch ${i} attempt ${attempt}: ${error.message}`);
			await sleep(2000 * (attempt + 1));
		}
	}
	if (i % 500 === 0) {
		console.log(`${i + 50}/${queue.length} batches, ${done} titles`);
		await sleep(1200);
	} else {
		await sleep(750);
	}
}

const json = JSON.stringify(out);
const gz = gzipSync(Buffer.from(json), { level: 9 });
writeFileSync('data/anilist-extras.json.gz', gz);
writeFileSync('data/anilist-extras.json.gz.b64', gz.toString('base64'));
console.log(
	`titles ${Object.keys(out).length}, raw ${(json.length / 1e6).toFixed(2)}MB, gz ${(gz.length / 1e6).toFixed(2)}MB`
);
