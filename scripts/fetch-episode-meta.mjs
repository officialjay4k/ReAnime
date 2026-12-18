#!/usr/bin/env node
/**
 * Pull per-episode metadata (title, synopsis, air date, still) from TMDB for every
 * catalog title that has a TMDB id, and write it to data/episodes-meta.json.
 *
 * The mirror in data/episodes-full.json.gz only carries numbers and air dates, so
 * the watch rail and the detail page would otherwise fall back to "Episode N".
 * TMDB is the same public source the catalog already uses for logos and stills.
 *
 *   TMDB_API_KEY=... node scripts/fetch-episode-meta.mjs
 */
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';

const KEY = process.env.TMDB_API_KEY;
if (!KEY) {
	console.error('TMDB_API_KEY is required');
	process.exit(1);
}

const OUT = 'data/episodes-meta.json';
const CONCURRENCY = 8;

const details = JSON.parse(gunzipSync(readFileSync('data/anime-detail.json.gz')).toString());
const anime = Object.values(details).map((row) => row.anime ?? row);

const meta = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};

const still = (path) => (path ? `https://image.tmdb.org/t/p/w300${path}` : null);

async function season(tmdbId, seasonNumber) {
	const url = `https://api.themoviedb.org/3/tv/${tmdbId}/season/${seasonNumber}?api_key=${KEY}`;
	const res = await fetch(url);
	if (!res.ok) return null;
	return res.json();
}

async function one(entry) {
	const id = entry.themoviedb_id;
	if (!id) return;
	const seasonNumber = Number(entry.external_seasons?.tmdb ?? 1) || 1;
	if (meta[entry.anime_id]?.season === seasonNumber && meta[entry.anime_id]?.episodes?.length) return;
	const data = await season(id, seasonNumber);
	if (!data?.episodes?.length) return;
	meta[entry.anime_id] = {
		season: seasonNumber,
		episodes: data.episodes.map((ep) => ({
			number: ep.episode_number,
			title: ep.name || null,
			description: ep.overview || null,
			aired: ep.air_date ? `${ep.air_date}T00:00:00Z` : null,
			thumbnail: still(ep.still_path)
		}))
	};
}

let cursor = 0;
let done = 0;
async function worker() {
	while (cursor < anime.length) {
		const entry = anime[cursor++];
		try {
			await one(entry);
		} catch (error) {
			console.error('skip', entry.anime_id, error.message);
		}
		if (++done % 25 === 0) {
			writeFileSync(OUT, JSON.stringify(meta));
			console.log(`${done}/${anime.length}`);
		}
	}
}

await Promise.all(Array.from({ length: CONCURRENCY }, worker));
writeFileSync(OUT, JSON.stringify(meta));
console.log(`wrote ${Object.keys(meta).length} titles to ${OUT}`);
