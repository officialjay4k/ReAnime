#!/usr/bin/env node
/**
 * Bring the episode mirrors back in step with AniList for every title that is
 * still releasing.
 *
 * `fetch-airing.mjs` only ever fills a gap (`if (airing[id]?.length) return`), so
 * a title that started airing while the snapshot was built keeps its old episode
 * count for ever: the watch rail ends one episode short and the countdown points
 * at an episode that has already aired. This appends the episodes AniList now
 * reports, rewrites the upcoming schedule, and corrects `episodes_total`/`status`
 * on the detail row.
 *
 *   node scripts/refresh-airing.mjs [--dry]
 *
 * Then re-run `scripts/encode-data-blobs.mjs` so the bundle picks the new blobs up.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { gunzipSync, gzipSync } from 'node:zlib';

const DRY = process.argv.includes('--dry');
// `--offline` skips AniList and only closes the episodes.json mirror gap.
const OFFLINE = process.argv.includes('--offline');
const ENDPOINT = 'https://graphql.anilist.co';
const DETAIL = 'data/anime-detail.json.gz';
const EPISODES = 'data/episodes-full.json.gz';
const AIRING = 'data/airing.json';
const EPISODES_JSON = 'data/episodes.json';

const QUERY = `query ($id: Int) {
  Media(id: $id, type: ANIME) {
    id
    episodes
    status
    airingSchedule(perPage: 50) { nodes { episode airingAt } }
  }
}`;

const read = (path) => JSON.parse(gunzipSync(readFileSync(path)).toString());
const write = (path, value) =>
	writeFileSync(path, gzipSync(Buffer.from(JSON.stringify(value)), { level: 9 }));

const details = read(DETAIL);
const episodes = read(EPISODES);
const airing = JSON.parse(readFileSync(AIRING, 'utf8'));
const episodesJson = JSON.parse(readFileSync(EPISODES_JSON, 'utf8'));

const releasing = Object.entries(details).filter(
	([, row]) => /RELEASING/i.test(String(row.anime?.status ?? '')) && row.anime?.anilist_id
);

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function media(id) {
	for (let attempt = 0; attempt < 8; attempt++) {
		const res = await fetch(ENDPOINT, {
			method: 'POST',
			headers: { 'content-type': 'application/json', accept: 'application/json' },
			body: JSON.stringify({ query: QUERY, variables: { id } })
		});
		if (res.status === 429) {
			const wait = Number(res.headers.get('retry-after') ?? 15);
			await sleep((Number.isFinite(wait) ? wait : 15) * 1000);
			continue;
		}
		if (!res.ok) throw new Error(`anilist ${res.status}`);
		const json = await res.json();
		if (json.errors?.length) throw new Error(json.errors[0].message);
		return json.data.Media;
	}
	throw new Error('anilist rate limited');
}

const report = [];

for (const [slug, row] of OFFLINE ? [] : releasing) {
	const anime = row.anime;
	const m = await media(anime.anilist_id);
	const schedule = (m.airingSchedule?.nodes ?? []).filter((n) => n?.episode);
	const aired = schedule.filter((n) => n.airingAt * 1000 <= Date.now());
	const upcoming = schedule.filter((n) => n.airingAt * 1000 > Date.now());
	const listed = episodes[slug] ?? [];
	const highest = listed.reduce((max, e) => Math.max(max, Number(e.episode_number ?? 0)), 0);

	const added = [];
	for (const node of aired) {
		if (node.episode <= highest) continue;
		added.push({
			number: node.episode,
			episode_number: node.episode,
			episodeId: `ep-${node.episode}`,
			title: `Episode ${node.episode}`,
			aired: new Date(node.airingAt * 1000).toISOString(),
			filler: false,
			recap: false,
			playable: true,
			subbed: true,
			dubbed: false
		});
	}
	if (added.length) {
		added.sort((a, b) => a.number - b.number);
		episodes[slug] = [...listed, ...added];
	}

	// The home rails read `episodes.json`, which carries richer rows; keep the two
	// mirrors in step by appending whatever the other one gained.
	const have = new Set((episodesJson[slug] ?? []).map((e) => Number(e.episode_number)));
	const missing = (episodes[slug] ?? []).filter((e) => !have.has(Number(e.episode_number)));
	if (missing.length) {
		episodesJson[slug] = [
			...(episodesJson[slug] ?? []),
			...missing.map((e) => ({
				episode_number: Number(e.episode_number),
				episodeId: e.episodeId ?? `ep-${e.episode_number}`,
				title: e.title ?? `Episode ${e.episode_number}`,
				thumbnail: e.thumbnail ?? null,
				aired: e.aired ?? null,
				playable: e.playable ?? true,
				dubbed: e.dubbed ?? false,
				subbed: e.subbed ?? true,
				duration: e.duration ?? null,
				description: e.description ?? '',
				is_filler: e.filler ?? false,
				is_recap: e.recap ?? false,
				site: e.site ?? null,
				url: e.url ?? null
			}))
		];
	}

	const total = m.episodes ?? null;
	if (total && anime.episodes_total !== total) anime.episodes_total = total;
	else if (!total) {
		const known = (episodes[slug] ?? []).reduce(
			(max, e) => Math.max(max, Number(e.episode_number ?? 0)),
			0
		);
		if (known && anime.episodes_total !== known) anime.episodes_total = known;
	}
	if (m.status && anime.status !== m.status) anime.status = m.status;

	airing[slug] = upcoming
		.sort((a, b) => a.episode - b.episode)
		.map((n) => ({ episode: n.episode, airing_at: new Date(n.airingAt * 1000).toISOString() }));

	report.push({
		slug,
		added: added.map((e) => e.number),
		total: anime.episodes_total,
		status: anime.status,
		upcoming: airing[slug].length
	});
	if (report.length % 10 === 0) console.log(`  ...${report.length}/${releasing.length}`);
	await sleep(1100);
}

// Titles that finished airing while the snapshot was stale drop out of the loop
// above, so close the mirror gap for every slug the episode blob carries.
let backfilled = 0;
for (const [slug, rows] of Object.entries(episodes)) {
	const have = new Set((episodesJson[slug] ?? []).map((e) => Number(e.episode_number)));
	const missing = rows.filter((e) => !have.has(Number(e.episode_number)));
	if (!missing.length) continue;
	episodesJson[slug] = [
		...(episodesJson[slug] ?? []),
		...missing.map((e) => ({
			episode_number: Number(e.episode_number),
			episodeId: e.episodeId ?? `ep-${e.episode_number}`,
			title: e.title ?? `Episode ${e.episode_number}`,
			thumbnail: e.thumbnail ?? null,
			aired: e.aired ?? null,
			playable: e.playable ?? true,
			dubbed: e.dubbed ?? false,
			subbed: e.subbed ?? true,
			duration: e.duration ?? null,
			description: e.description ?? '',
			is_filler: e.filler ?? false,
			is_recap: e.recap ?? false,
			site: e.site ?? null,
			url: e.url ?? null
		}))
	];
	backfilled += missing.length;
}
if (backfilled) console.log(`episodes.json: ${backfilled} rows backfilled from the episode blob`);

const changed = report.filter((r) => r.added.length || r.upcoming);
console.log(`checked ${report.length} releasing titles, ${changed.length} moved`);
for (const r of changed) {
	console.log(
		`  ${r.slug}: +${r.added.length ? r.added.join(',') : '0'} -> ${r.total ?? '?'} eps (${r.status}), ${r.upcoming} upcoming`
	);
}

if (DRY) {
	console.log('dry run: nothing written');
} else {
	write(DETAIL, details);
	write(EPISODES, episodes);
	writeFileSync(AIRING, JSON.stringify(airing));
	writeFileSync(EPISODES_JSON, JSON.stringify(episodesJson));
	console.log('wrote', DETAIL, EPISODES, EPISODES_JSON, AIRING);
}
