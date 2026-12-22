/**
 * The activity page's arithmetic.
 *
 * Every number here is counted from rows the account already owns — watch
 * progress, credited watch sessions, list changes, comments and posts. A member
 * with no rows gets zeroes and empty states, never an illustrative figure.
 *
 * The shapes match the reference page: six tiles per range, two heatmaps, a
 * weekday/hour punchcard, six monthly bars, genre and title rankings, a dated
 * trace, a season line and an all-time table.
 */
import { db, levelFromXp, xpForLevel, type User } from '$lib/server/db';
import { resolveAnime } from '$lib/server/store';
import { cachedAnime, idToLookup } from '$lib/server/anime-resolve';
import {
        FOLDER_COLOUR,
        FOLDER_VERB,
        KIND_VERB,
        MONTHS,
        durationText,
        type ActivityPayload,
        type Event,
        type FeedDay,
        type FeedItem,
        type Heat,
        type HeatCell,
        type MonthBar,
        type Punch,
        type RangeKey,
        type Tile
} from '$lib/activity';

export type {
        ActivityPayload,
        FeedDay,
        FeedItem,
        Heat,
        MonthBar,
        Punch,
        RangeKey,
        Tile
};
export { durationText };

const LONG_MONTHS = [
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December'
];
const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

const DAY_MS = 86_400_000;

const dayKey = (iso: string): string => String(iso ?? '').slice(0, 10);

const minutesOf = (seconds: number): number => Math.round(seconds / 60);

/** `oshi-no-ko-knjx62` → `Oshi No Ko`, for a title the mirror has no record of. */
const titleFromId = (id: string): string =>
        (idToLookup(id).search ?? id)
                .split(/[\s-]+/)
                .filter(Boolean)
                .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
                .join(' ');

/**
 * A slug can name several seasons, and the resolver answers with the first one it
 * finds — so a guess is only taken when the id agrees with it. Anything else is
 * left nameless rather than labelled with the wrong show.
 */
const animeById = (id: string) => {
        const exact = cachedAnime(id) ?? resolveAnime(id);
        return exact && (exact.anime_id === id || exact.anime_id === undefined) ? exact : null;
};


/** "+141", "−100%", "+202.7K" — a change chip only when the number moved. */
function deltaChip(current: number, previous: number): Tile['delta'] {
        if (current === previous) return undefined;
        const diff = current - previous;
        if (previous > 0) {
                const pct = Math.round((diff / previous) * 100);
                if (pct === 0) return undefined;
                return { text: `${pct > 0 ? '+' : '−'}${Math.abs(pct)}%`, dir: pct > 0 ? 'up' : 'down' };
        }
        const abs = Math.abs(diff);
        const text = abs >= 1000 ? `${(abs / 1000).toFixed(1)}K` : String(abs);
        return { text: `${diff > 0 ? '+' : '−'}${text}`, dir: diff > 0 ? 'up' : 'down' };
}

/** Anime runtime in minutes, from "24 min" or a bare number. */
function runtimeOf(duration: string | undefined, fallback = 24): number {
        const n = Number(String(duration ?? '').replace(/[^\d.]/g, ''));
        return Number.isFinite(n) && n > 0 ? n : fallback;
}

/** Everything the page counts, gathered once. */
function eventsFor(owner: User): Event[] {
        const doc = db();
        const events: Event[] = [];

        for (const row of doc.progress ?? []) {
                if (row.user_id !== owner.id) continue;
                events.push({
                        at: row.updated_at,
                        kind: 'episode',
                        animeId: row.anime_id,
                        episode: row.episode_id
                });
        }
        for (const row of doc.watch_sessions ?? []) {
                if (row.user_id !== owner.id) continue;
                events.push({
                        at: row.last_beat_at ?? row.started_at,
                        kind: 'episode',
                        animeId: row.anime_id,
                        episode: row.episode_id,
                        seconds: Math.max(0, Number(row.seconds) || 0)
                });
        }
        for (const row of doc.watchlist ?? []) {
                if (row.user_id !== owner.id) continue;
                events.push({ at: row.added_at, kind: 'list', animeId: row.anime_id, folder: row.status });
        }
        for (const row of doc.comments ?? []) {
                if (row.user_id !== owner.id) continue;
                events.push({ at: row.created_at, kind: 'comment', animeId: row.target_id });
        }
        for (const row of doc.posts ?? []) {
                if (row.user_id !== owner.id) continue;
                events.push({ at: row.created_at, kind: 'post' });
        }
        return events.filter((e) => Boolean(e.at)).sort((a, b) => b.at.localeCompare(a.at));
}

/** Episodes credited in a window: one per progress row, never the heartbeats. */
const episodesOf = (events: Event[], from: number, to: number): Event[] =>
        events.filter((e) => {
                if (e.kind !== 'episode') return false;
                const at = Date.parse(e.at);
                return at >= from && at < to;
        });

/** The same progress row is repeated by its session rows; count each episode once. */
function uniqueEpisodes(rows: Event[]): Event[] {
        const byKey = new Map<string, Event>();
        for (const row of rows) {
                const key = `${row.animeId}|${row.episode}`;
                const seen = byKey.get(key);
                if (!seen) {
                        byKey.set(key, { ...row });
                        continue;
                }
                // A progress row and the credited session are the same episode; only the
                // session carries the seconds, so keep the earlier watch and the pay.
                byKey.set(key, {
                        ...seen,
                        at: seen.at <= row.at ? seen.at : row.at,
                        seconds: Math.max(seen.seconds ?? 0, row.seconds ?? 0)
                });
        }
        return [...byKey.values()];
}

const secondsOf = (rows: Event[]): number => rows.reduce((sum, r) => sum + (r.seconds ?? 0), 0);

function heatFor(events: Event[], cols: number, label: string): Heat {
        const counts = new Map<string, { episodes: number; social: number }>();
        const bump = (iso: string, key: 'episodes' | 'social') => {
                const day = dayKey(iso);
                const row = counts.get(day) ?? { episodes: 0, social: 0 };
                row[key] += 1;
                counts.set(day, row);
        };
        for (const event of events) {
                if (event.kind === 'episode') bump(event.at, 'episodes');
                if (event.kind === 'comment' || event.kind === 'post') bump(event.at, 'social');
        }

        const today = new Date();
        const cells: HeatCell[] = [];
        const months: { col: number; label: string }[] = [];
        let activeDays = 0;
        let episodes = 0;
        let social = 0;

        // The grid reads left to right, Monday first, and the last column is the current
        // week in full — days still to come sit in it as empty cells, as they do upstream.
        const weekday = (today.getUTCDay() + 6) % 7;
        const start = new Date(today.getTime() - (weekday + (cols - 1) * 7) * DAY_MS);
        let previousMonth = -1;

        for (let i = 0; i < cols * 7; i++) {
                const date = new Date(start.getTime() + i * DAY_MS);
                const col = Math.floor(i / 7);
                const key = date.toISOString().slice(0, 10);
                const row = counts.get(key);
                const n = (row?.episodes ?? 0) + (row?.social ?? 0);
                if (n > 0) activeDays += 1;
                episodes += row?.episodes ?? 0;
                social += row?.social ?? 0;

                const parts: string[] = [];
                if (row?.episodes) parts.push(`${row.episodes} ${row.episodes === 1 ? 'episode' : 'episodes'}`);
                if (row?.social) parts.push(`${row.social} ${row.social === 1 ? 'post' : 'posts'}`);
                const title = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}: ${parts.length ? parts.join(', ') : 'nothing'}`;

                cells.push({
                        col,
                        row: i % 7,
                        level: n === 0 ? 0 : n <= 2 ? 1 : n <= 4 ? 2 : n <= 7 ? 3 : 4,
                        title
                });

                // The first column of a month carries its name, so a month that starts
                // before the window still gets one.
                if (date.getUTCMonth() !== previousMonth) {
                        if (!months.some((m) => m.col === col)) {
                                months.push({ col, label: MONTHS[date.getUTCMonth()] });
                        }
                        previousMonth = date.getUTCMonth();
                }
        }

        const socialText = `${social} ${social === 1 ? 'comment' : 'comments'} & ${social === 1 ? 'post' : 'posts'}`;
        const summary = `${activeDays} active ${activeDays === 1 ? 'day' : 'days'} · ${episodes} ${episodes === 1 ? 'episode' : 'episodes'} · ${socialText}`;
        const oldest = `${MONTHS[start.getUTCMonth()]} ${start.getUTCFullYear()}`;

        return {
                cols,
                cells,
                months: months.sort((a, b) => a.col - b.col),
                summary,
                aria: `${label} activity, ${oldest} to today`
        };
}

function punchFor(events: Event[]): Punch {
        const cells = new Array(168).fill(0) as number[];
        for (const event of events) {
                if (event.kind !== 'episode') continue;
                const at = new Date(event.at);
                const weekday = (at.getUTCDay() + 6) % 7;
                cells[weekday * 24 + at.getUTCHours()] += 1;
        }
        const max = Math.max(0, ...cells);
        return {
                cells,
                max,
                empty: max === 0,
                days: DAYS,
                hours: ['00:00', '06:00', '12:00', '18:00']
        };
}

function monthBars(events: Event[]): { n: number; bars: MonthBar[]; yLabels: { at: number; text: string }[]; peak: { label: string; text: string } | null } {
        const n = 6;
        const now = new Date();
        const buckets: { label: string; minutes: number; episodes: number }[] = [];
        for (let i = n - 1; i >= 0; i--) {
                const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i, 1));
                const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - i + 1, 1));
                const seconds = secondsOf(
                        events.filter((e) => {
                                if (e.kind !== 'episode') return false;
                                const at = Date.parse(e.at);
                                return at >= start.getTime() && at < end.getTime();
                        })
                );
                const count = events.filter((e) => {
                        if (e.kind !== 'episode') return false;
                        const at = Date.parse(e.at);
                        return at >= start.getTime() && at < end.getTime();
                }).length;
                buckets.push({ label: MONTHS[start.getUTCMonth()], minutes: minutesOf(seconds), episodes: count });
        }
        const peakMinutes = Math.max(1, ...buckets.map((b) => b.minutes));
        const bars = buckets.map((b) => ({
                label: b.label,
                minutes: b.minutes,
                episodes: b.episodes,
                pct: b.minutes ? Math.max(2, Math.round((b.minutes / peakMinutes) * 1000) / 10) : 0
        }));
        const top = buckets.reduce((best, b) => (b.minutes > best.minutes ? b : best), buckets[0]);
        return {
                n,
                bars,
                yLabels: [
                        { at: 0, text: '0' },
                        { at: 50, text: durationText(peakMinutes / 2) },
                        { at: 100, text: durationText(peakMinutes) }
                ],
                peak: top && top.minutes > 0 ? { label: top.label, text: durationText(top.minutes) } : null
        };
}

function feedFor(events: Event[], limit: number): { days: FeedDay[]; hasMore: boolean } {
        const shown = events.slice(0, limit);
        const days: FeedDay[] = [];
        for (const event of shown) {
                const date = new Date(event.at);
                const label = `${MONTHS[date.getUTCMonth()]} ${date.getUTCDate()}`;
                let bucket = days.find((d) => d.label === label);
                if (!bucket) {
                        bucket = { label, items: [] };
                        days.push(bucket);
                }
                const anime = event.animeId ? animeById(event.animeId) : undefined;
                const title = anime?.title?.english || anime?.title?.romaji || (event.animeId ? titleFromId(event.animeId) : '');
                const cover = anime?.cover_image?.medium || anime?.cover_image?.large || '';
                const href = event.animeId ? `/anime/${event.animeId}` : '/';
                const time = `${String(date.getUTCHours()).padStart(2, '0')}:${String(date.getUTCMinutes()).padStart(2, '0')}`;
                const verb =
                        event.kind === 'list'
                                ? (FOLDER_VERB[event.folder ?? ''] ?? 'Updated')
                                : (KIND_VERB[event.kind] ?? 'Updated');
                bucket.items.push({
                        time,
                        iso: event.at,
                        verb,
                        colour:
                                event.kind === 'episode'
                                        ? 'var(--primary)'
                                        : (FOLDER_COLOUR[event.folder ?? ''] ?? '#a1a1aa'),
                        href,
                        title,
                        cover
                });
        }
        return { days, hasMore: events.length > limit };
}

export function activityFor(owner: User, options: { limit?: number } = {}): ActivityPayload {
        const events = eventsFor(owner);
        const episodes = uniqueEpisodes(events);
        const now = Date.now();

        const window = (days: number) => {
                const to = now;
                const from = now - days * DAY_MS;
                const before = from - days * DAY_MS;
                return {
                        episodes: episodesOf(episodes, from, to),
                        previous: episodesOf(episodes, before, from)
                };
        };

        const listRows = (db().watchlist ?? []).filter((row) => row.user_id === owner.id);
        const comments = (db().comments ?? []).filter((row) => row.user_id === owner.id);
        const posts = (db().posts ?? []).filter((row) => row.user_id === owner.id);
        const socialCount = comments.length + posts.length;

        const activeDaysBetween = (from: number, to: number) => {
                const days = new Set<string>();
                for (const event of episodes) {
                        const at = Date.parse(event.at);
                        if (at >= from && at < to) days.add(dayKey(event.at));
                }
                for (const row of [...comments, ...posts]) {
                        const at = Date.parse(row.created_at);
                        if (at >= from && at < to) days.add(dayKey(row.created_at));
                }
                return days.size;
        };

        const animeCount = (rows: Event[]) => new Set(rows.map((r) => r.animeId)).size;
        const secondsBetween = (rows: Event[]) => secondsOf(rows);

        const tileSet = (days: number | null): { note: string | null; tiles: Tile[] } => {
                if (days === null) {
                        const totalMinutes = minutesOf(secondsBetween(episodes));
                        const totalEpisodes = episodes.length;
                        const totalAnime = animeCount(episodes);
                        const completed = listRows.filter((row) => row.status === 'Completed').length;
                        const joined = new Date(owner.created_at);
                        return {
                                note: null,
                                tiles: [
                                        {
                                                label: 'Watch time',
                                                value: durationText(totalMinutes),
                                                sub: `since ${MONTHS[joined.getUTCMonth()]} ${joined.getUTCFullYear()}`
                                        },
                                        { label: 'Episodes', value: String(totalEpisodes) },
                                        {
                                                label: 'Anime',
                                                value: String(totalAnime),
                                                sub: totalAnime
                                                        ? `${(totalEpisodes / totalAnime).toFixed(1)} episodes each`
                                                        : undefined
                                        },
                                        { label: 'Completed', value: String(completed) },
                                        { label: 'Comments', value: String(socialCount) },
                                        {
                                                label: 'Best streak',
                                                value: String(owner.streak ?? 0),
                                                unit: 'days'
                                        }
                                ]
                        };
                }
                const from = now - days * DAY_MS;
                const before = from - days * DAY_MS;
                const current = episodesOf(episodes, from, now);
                const previous = episodesOf(episodes, before, from);
                const currentMinutes = minutesOf(secondsBetween(current));
                const previousMinutes = minutesOf(secondsBetween(previous));
                const currentActive = activeDaysBetween(from, now);
                const previousActive = activeDaysBetween(before, from);
                const currentAnime = animeCount(current);
                const completedNow = listRows.filter(
                        (row) => row.status === 'Completed' && Date.parse(row.updated_at) >= from
                ).length;
                const completedBefore = listRows.filter(
                        (row) =>
                                row.status === 'Completed' &&
                                Date.parse(row.updated_at) >= before &&
                                Date.parse(row.updated_at) < from
                ).length;
                const socialNow = [...comments, ...posts].filter((row) => Date.parse(row.created_at) >= from).length;
                const socialBefore = [...comments, ...posts].filter((row) => {
                        const at = Date.parse(row.created_at);
                        return at >= before && at < from;
                }).length;

                const perActive = currentActive ? durationText(currentMinutes / currentActive) : null;
                return {
                        note: `Compared with the ${days} days before`,
                        tiles: [
                                {
                                        label: 'Watch time',
                                        value: durationText(currentMinutes),
                                        delta: deltaChip(currentMinutes, previousMinutes),
                                        sub: perActive ? `${perActive} per active day` : undefined
                                },
                                {
                                        label: 'Episodes',
                                        value: String(current.length),
                                        delta: deltaChip(current.length, previous.length)
                                },
                                {
                                        label: 'Anime',
                                        value: String(currentAnime),
                                        sub: currentAnime
                                                ? `${(current.length / currentAnime).toFixed(1)} episodes each`
                                                : undefined
                                },
                                {
                                        label: 'Completed',
                                        value: String(completedNow),
                                        delta: deltaChip(completedNow, completedBefore)
                                },
                                { label: 'Comments', value: String(socialNow) },
                                {
                                        label: 'Active days',
                                        value: String(currentActive),
                                        unit: `/ ${days}`,
                                        delta: deltaChip(currentActive, previousActive)
                                }
                        ]
                };
        };

        const byAnime = new Map<string, { episodes: number; seconds: number }>();
        for (const event of episodes) {
                if (!event.animeId) continue;
                const row = byAnime.get(event.animeId) ?? { episodes: 0, seconds: 0 };
                row.episodes += 1;
                row.seconds += event.seconds ?? 0;
                byAnime.set(event.animeId, row);
        }

        const genreCounts = new Map<string, number>();
        for (const [animeId, row] of byAnime) {
                const anime = animeById(animeId);
                for (const genre of anime?.genres ?? []) {
                        genreCounts.set(genre, (genreCounts.get(genre) ?? 0) + row.episodes);
                }
        }
        const ranked = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
        const genreTop = ranked.length ? ranked[0][1] : 0;
        const genres = ranked.map(([name, count]) => ({
                name,
                episodes: count,
                pct: genreTop ? Math.round((count / genreTop) * 100) : 0
        }));

        const topEpisodes = Math.max(1, ...[...byAnime.values()].map((row) => row.episodes));
        const top = [...byAnime.entries()]
                .sort((a, b) => b[1].episodes - a[1].episodes)
                .slice(0, 5)
                .map(([animeId, row]) => {
                        const anime = animeById(animeId);
                        return {
                                slug: animeId,
                                title: anime?.title?.english || anime?.title?.romaji || titleFromId(animeId),
                                cover: anime?.cover_image?.medium || anime?.cover_image?.large || '',
                                episodes: row.episodes,
                                total: anime?.episodes ?? anime?.episodes_total ?? 0,
                                minutes: minutesOf(row.seconds),
                                sub: `${row.episodes}${anime?.episodes ? ` of ${anime.episodes}` : ''} ${row.episodes === 1 ? 'episode' : 'episodes'} · ${durationText(minutesOf(row.seconds))}`,
                                pct: Math.round((row.episodes / topEpisodes) * 100)
                        };
                });

        const libraryTotal = listRows.length;
        const count = (status: string) => listRows.filter((row) => row.status === status).length;
        const libraryRows = [
                { label: 'Watching', value: count('Watching') + count('Rewatching'), colour: 'var(--primary)' },
                { label: 'Completed', value: count('Completed'), colour: '#22c55e' },
                { label: 'Planning', value: count('Planning'), colour: '#f59e0b' }
        ].map((row) => ({ ...row, pct: libraryTotal ? (row.value / libraryTotal) * 100 : 0 }));

        const joined = new Date(owner.created_at);
        const { level, into, need } = levelFromXp(owner.xp);

        // The season line ranks this account against the other accounts that
        // watched anything in the same 90 days. One active viewer is not a rank.
        const seasonFrom = now - 90 * DAY_MS;
        const activeByUser = new Map<string, number>();
        for (const row of db().progress ?? []) {
                if (Date.parse(row.updated_at) < seasonFrom) continue;
                activeByUser.set(row.user_id, (activeByUser.get(row.user_id) ?? 0) + 1);
        }
        const mine = activeByUser.get(owner.id) ?? 0;
        const season =
                mine > 0 && activeByUser.size > 1
                        ? {
                                        rows: [
                                                {
                                                        name: 'Episodes, last 90 days',
                                                        value: String(mine),
                                                        pct: Math.round(
                                                                (mine / Math.max(...activeByUser.values())) * 100
                                                        )
                                                },
                                                {
                                                        name: 'Viewers active',
                                                        value: String(activeByUser.size),
                                                        pct: 100
                                                }
                                        ]
                                }
                        : null;

        return {
                header: {
                        level,
                        into,
                        need,
                        streak: owner.streak ?? 0,
                        bestStreak: owner.streak ?? 0
                },
                library: { total: libraryTotal, rows: libraryRows },
                ranges: {
                        '30d': tileSet(30),
                        '90d': tileSet(90),
                        '1y': tileSet(365),
                        all: tileSet(null)
                },
                year: heatFor(events, 54, 'Year'),
                half: heatFor(events, 27, 'Six month'),
                punch: punchFor(episodes),
                months: monthBars(episodes),
                genres,
                top,
                feed: feedFor(events, options.limit ?? 5),
                season,
                allTime: {
                        memberSince: `${LONG_MONTHS[joined.getUTCMonth()]} ${joined.getUTCFullYear()}`,
                        watchTime: durationText(minutesOf(secondsBetween(episodes))),
                        episodes: episodes.length,
                        anime: animeCount(episodes),
                        completed: count('Completed'),
                        bestStreak: owner.streak ?? 0,
                        xp: (owner.xp * 100).toLocaleString('en-US')
                }
        };
}

/** The public feed endpoint's shape: the same rows, paginated. */
export function activityFeed(owner: User, limit: number, before?: string) {
        const events = eventsFor(owner).filter((event) => !before || event.at < before);
        const page = events.slice(0, limit);
        return {
                has_more: events.length > limit,
                items: page.map((event) => {
                        const anime = event.animeId ? animeById(event.animeId) : undefined;
                        return {
                                kind: event.kind === 'list' ? 'list' : event.kind,
                                time: event.at,
                                link: event.animeId ? `/anime/${event.animeId}` : null,
                                folder: event.folder ? event.folder.toUpperCase() : undefined,
                                anime: event.animeId
                                        ? {
                                                        id: event.animeId,
                                                        slug: event.animeId,
                                                        title: anime?.title?.english || anime?.title?.romaji || titleFromId(event.animeId),
                                                        titleRomaji: anime?.title?.romaji || '',
                                                        cover: anime?.cover_image?.medium || ''
                                                }
                                        : null
                        };
                }),
                library: true,
                next_before: page.length ? page[page.length - 1].at : '',
                success: true
        };
}

export const xpNeed = (level: number): number => xpForLevel(level) * 100;
