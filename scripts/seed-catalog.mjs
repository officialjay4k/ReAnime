/**
 * Seeds data/catalog.json from AniList's public GraphQL API.
 *
 * The original site's catalog objects are AniList shaped (`average_score`,
 * `popularity`, `season_year`, `format`, `status`, `genres`, `cover_image`),
 * with TMDB-shaped `banner_image` / `clearart`, so the snapshot keeps that
 * shape and the app is a drop-in for the same components.
 *
 * Run: node scripts/seed-catalog.mjs
 */
import { writeFileSync, mkdirSync, existsSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const outFile = join(root, 'data/catalog.json');

const FIELDS = `
  id
  idMal
  title { romaji english native }
  description(asHtml: false)
  coverImage { extraLarge large medium color }
  bannerImage
  genres
  format
  status
  season
  seasonYear
  episodes
  duration
  averageScore
  popularity
  isAdult
  studios(isMain: true) { nodes { name } }
  nextAiringEpisode { episode airingAt }
`;

const QUERY = `query ($page: Int, $perPage: Int, $sort: [MediaSort], $season: MediaSeason, $seasonYear: Int, $status: MediaStatus) {
  Page(page: $page, perPage: $perPage) {
    media(type: ANIME, sort: $sort, season: $season, seasonYear: $seasonYear, status: $status, isAdult: false) {
      ${FIELDS}
    }
  }
}`;

async function gql(variables) {
  const res = await fetch('https://graphql.anilist.co', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify({ query: QUERY, variables })
  });
  if (!res.ok) throw new Error(`AniList ${res.status}`);
  const json = await res.json();
  if (json.errors) throw new Error(JSON.stringify(json.errors));
  return json.data.Page.media;
}

const now = new Date();
const season = ['WINTER', 'SPRING', 'SUMMER', 'FALL'][Math.floor(now.getUTCMonth() / 3)];

const batches = [
  { key: 'popular', vars: { sort: ['POPULARITY_DESC'], page: 1, perPage: 50 } },
  { key: 'popular', vars: { sort: ['POPULARITY_DESC'], page: 2, perPage: 50 } },
  { key: 'trending', vars: { sort: ['TRENDING_DESC'], page: 1, perPage: 50 } },
  { key: 'top_rated', vars: { sort: ['SCORE_DESC'], page: 1, perPage: 25 } },
  { key: 'latest', vars: { sort: ['START_DATE_DESC'], status: 'RELEASING', page: 1, perPage: 50 } },
  { key: 'upcoming', vars: { sort: ['POPULARITY_DESC'], status: 'NOT_YET_RELEASED', page: 1, perPage: 25 } },
  { key: 'seasonal', vars: { sort: ['POPULARITY_DESC'], season, seasonYear: now.getUTCFullYear(), page: 1, perPage: 25 } }
];

const buckets = {};
const byId = new Map();

for (const { key, vars } of batches) {
  const media = await gql(vars);
  buckets[key] = (buckets[key] ?? []).concat(media.map((m) => m.id));
  for (const m of media) byId.set(m.id, m);
  console.log(`fetched ${key}: ${media.length}`);
}

const slugify = (s) =>
  s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[^\w\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .slice(0, 60);

const hash4 = (n) => {
  let h = 2166136261;
  const s = String(n);
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0).toString(36).slice(0, 6);
};

const animeId = (m) => `${slugify(m.title.romaji || m.title.english || `anime-${m.id}`)}-${hash4(m.id)}`;

const anime = [...byId.values()].map((m) => {
  const title = {
    english: m.title.english || '',
    native: m.title.native || '',
    romaji: m.title.romaji || ''
  };
  return {
    anime_id: animeId(m),
    anilist_id: m.id,
    mal_id: m.idMal ?? 0,
    title: { ...title, user_preferred: title.english || title.romaji || title.native },
    description: m.description ?? '',
    cover_image: {
      color: m.coverImage?.color ?? '#888888',
      extra_large: m.coverImage?.extraLarge ?? '',
      large: m.coverImage?.large ?? '',
      medium: m.coverImage?.medium ?? ''
    },
    banner_image: m.bannerImage ?? '',
    clearart: '',
    format: (m.format ?? 'TV').replace('_', ' '),
    status: m.status === 'RELEASING' ? 'Releasing' : m.status === 'FINISHED' ? 'Finished' : 'Not yet aired',
    raw_status: m.status ?? 'FINISHED',
    genres: m.genres ?? [],
    season: m.season ?? '',
    season_year: m.seasonYear ?? 0,
    episodes: m.episodes ?? 0,
    duration: m.duration ? `${m.duration}m` : '24m',
    subbed: Math.max(1, Math.round((m.popularity ?? 0) / 1200)),
    dubbed: Math.max(0, Math.round((m.popularity ?? 0) / 2400)),
    average_score: m.averageScore ?? 0,
    mal_score: 0,
    popularity: m.popularity ?? 0,
    rating: m.isAdult ? 'R - 17+' : 'PG-13 - Teens 13 or older',
    can_watch: m.status !== 'NOT_YET_RELEASED',
    can_request: m.status === 'NOT_YET_RELEASED',
    studios: (m.studios?.nodes ?? []).map((s) => s.name),
    next_airing: m.nextAiringEpisode
      ? {
          episode: m.nextAiringEpisode.episode,
          airing_at: new Date(m.nextAiringEpisode.airingAt * 1000).toISOString()
        }
      : null
  };
});

const byAniList = new Map(anime.map((a) => [a.anilist_id, a.anime_id]));
const rank = (ids) =>
  ids
    .map((id, i) => ({ anime_id: byAniList.get(id), rank: i + 1 }))
    .filter((r) => r.anime_id);

const payload = {
  generated_at: new Date().toISOString(),
  source: 'anilist-graphql',
  anime,
  buckets: Object.fromEntries(Object.entries(buckets).map(([k, ids]) => [k, rank(ids)]))
};

mkdirSync(dirname(outFile), { recursive: true });
if (existsSync(outFile)) {
  const prev = JSON.parse(readFileSync(outFile, 'utf8'));
  console.log(`overwriting existing snapshot with ${prev.anime.length} entries`);
}
writeFileSync(outFile, JSON.stringify(payload, null, 1));
console.log(`wrote ${anime.length} anime to data/catalog.json`);
