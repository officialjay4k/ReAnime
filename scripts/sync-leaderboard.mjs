/**
 * Mirrors the public leaderboard and top-anime endpoints into data/.
 *
 * Both endpoints are unauthenticated JSON, so the snapshot is the same data a
 * logged-out browser receives. Run with `node scripts/sync-leaderboard.mjs`.
 */
import { writeFile } from 'node:fs/promises';

const BASE = 'https://reanime.cz/api/v1';
const RANGES = ['day', 'week', 'month'];
const PERIODS = ['day', 'week', 'month', 'year'];

const get = async (path) => {
	const res = await fetch(`${BASE}${path}`, {
		headers: { 'user-agent': 'Mozilla/5.0 (compatible; reanime-mirror/1.0)' }
	});
	if (!res.ok) throw new Error(`${path} -> ${res.status}`);
	return res.json();
};

const leaderboards = {};
for (const range of RANGES) {
	leaderboards[range] = await get(`/leaderboard?range=${range}`);
	console.log('leaderboard', range, Object.keys(leaderboards[range]).join(','));
}

const topAnime = {};
for (const period of PERIODS) {
	topAnime[period] = await get(`/top/anime?period=${period}&limit=20`);
	console.log('top anime', period, topAnime[period].data?.length ?? 0);
}

await writeFile('data/leaderboard.json', JSON.stringify(leaderboards));
await writeFile('data/top-anime.json', JSON.stringify(topAnime));
console.log('wrote data/leaderboard.json and data/top-anime.json');
