#!/usr/bin/env node
/**
 * Collect upcoming air times from AniList for every releasing title, so the watch
 * page can show "The next episode is expected to be released on ..." with a live
 * countdown like the original does.
 *
 *   node scripts/fetch-airing.mjs
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const OUT = 'data/airing.json';
const ENDPOINT = 'https://graphql.anilist.co';

const details = JSON.parse(gunzipSync(readFileSync('data/anime-detail.json.gz')).toString());
const anime = Object.values(details).map((row) => row.anime ?? row);

const airing = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

const QUERY = `query ($id: Int) {
  Media(id: $id) {
    id
    status
    nextAiringEpisode { episode airingAt }
    airingSchedule(perPage: 25, notYetAired: true) { nodes { episode airingAt } }
  }
}`;

async function one(entry) {
	const id = entry.anilist_id;
	if (!id) return;
	if (airing[entry.anime_id]?.length) return;
	const res = await fetch(ENDPOINT, {
		method: 'POST',
		headers: { 'content-type': 'application/json', accept: 'application/json' },
		body: JSON.stringify({ query: QUERY, variables: { id } })
	});
	if (res.status === 429) {
		await new Promise((r) => setTimeout(r, 3000));
		return one(entry);
	}
	if (!res.ok) return;
	const json = await res.json();
	const nodes = json?.data?.Media?.airingSchedule?.nodes ?? [];
	const next = json?.data?.Media?.nextAiringEpisode;
	const list = nodes
		.map((n) => ({ episode: n.episode, airing_at: new Date(n.airingAt * 1000).toISOString() }))
		.filter((n) => n.episode);
	if (next && !list.some((n) => n.episode === next.episode)) {
		list.push({ episode: next.episode, airing_at: new Date(next.airingAt * 1000).toISOString() });
	}
	if (list.length) airing[entry.anime_id] = list.sort((a, b) => a.episode - b.episode);
}

let done = 0;
for (const entry of anime) {
	try {
		await one(entry);
	} catch (error) {
		console.error('skip', entry.anime_id, error.message);
	}
	if (++done % 20 === 0) {
		writeFileSync(OUT, JSON.stringify(airing));
		console.log(`${done}/${anime.length}`);
	}
	await new Promise((r) => setTimeout(r, 700));
}

writeFileSync(OUT, JSON.stringify(airing));
console.log(`wrote ${Object.keys(airing).length} titles to ${OUT}`);
