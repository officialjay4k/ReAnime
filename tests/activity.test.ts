import { describe, expect, it } from 'vitest';
import { call, signup } from './helpers/api';
import { db } from '../src/lib/server/db';
import { activityFor } from '../src/lib/server/activity';

const DAY = 86_400_000;

const activity = (name: string) => activityFor(member(name)) as unknown as Record<string, any>;

const member = (username: string) => {
        const user = db().users.find((row) => row.username === username);
        if (!user) throw new Error(`no member ${username}`);
        return user;
};

/** One episode watched now, on a title the catalogue does not hold. */
const watch = async (token: string, animeId: string, episode: string, at?: string) => {
        const res = await call(token, '/watch/progress', {
                method: 'POST',
                body: { animeId, episodeId: episode, currentTime: 1400, duration: 1440 }
        });
        expect(res.status).toBe(200);
        if (at) {
                const owner = db().sessions.find((row) => row.token === token)?.user_id;
                const row = db().progress.find(
                        (r) =>
                                r.user_id === owner &&
                                r.anime_id === animeId &&
                                String(r.episode_id) === episode
                );
                if (!row) throw new Error(`progress row for ${animeId} ${episode} not stored`);
                row.updated_at = at;
        }
};

describe('the activity page', () => {
        it('draws the year grid Monday-first, oldest week to the current one', async () => {
                const { token, username } = await signup();
                const body = activity(username);

                expect(body.year.cells).toHaveLength(54 * 7);
                expect(body.half.cells).toHaveLength(27 * 7);

                // Every column starts on a Monday, and the first column is the oldest.
                expect(body.year.cells[0].row).toBe(0);
                expect(body.year.cells[7].col).toBe(1);
                const first = new Date(`${body.year.cells[0].title.split(':')[0]} ${new Date().getUTCFullYear()}`);
                expect(Number.isNaN(first.getTime())).toBe(false);

                // The window ends with this week, so the last cell is Sunday of it.
                const last = body.year.cells[body.year.cells.length - 1];
                expect(last.col).toBe(53);
                expect(last.row).toBe(6);
        });

        it('lights today in the last column, on today’s weekday row', async () => {
                const { token, username } = await signup();
                await watch(token, 'probe-show-k3x9qa', '1');
                const body = activity(username);

                const lit = body.year.cells.filter((cell: { level: number }) => cell.level > 0);
                expect(lit).toHaveLength(1);
                expect(lit[0].col).toBe(53);
                expect(lit[0].row).toBe((new Date().getUTCDay() + 6) % 7);
                expect(body.year.summary).toMatch(/^1 active day · 1 episode · 0 comments & posts$/);
        });

        it('names a title the catalogue does not hold instead of guessing a season', async () => {
                const { token, username } = await signup();
                await watch(token, 'probe-show-k3x9qa', '1');
                const body = activity(username);

                expect(body.top[0].slug).toBe('probe-show-k3x9qa');
                expect(body.top[0].title).toBe('Probe Show');
                expect(body.top[0].sub).toBe('1 episode · 0m');
        });

        it('counts watch time from credited sessions only', async () => {
                const { token, username } = await signup();
                await watch(token, 'probe-show-k3x9qa', '1');
                const owner = member(username);
                const now = new Date().toISOString();
                const store = db();
                type Session = NonNullable<typeof store.watch_sessions>[number];
                store.watch_sessions ??= [];
                store.watch_sessions.push({
                        id: 'session-fixture',
                        user_id: owner.id,
                        anime_id: 'probe-show-k3x9qa',
                        episode_id: '1',
                        seconds: 900,
                        minutes: [],
                        started_at: now,
                        last_beat_at: now,
                        lease_expires_at: now,
                        paid_at: now,
                        anomalies: 0
                } as Session);

                const body = activity(username);
                expect(body.ranges['30d'].tiles[0]).toMatchObject({ label: 'Watch time', value: '15m' });
                expect(body.allTime.watchTime).toBe('15m');
        });

        it('separates this month from the ones before it', async () => {
                const { token, username } = await signup();
                const twoMonthsAgo = new Date(Date.now() - 62 * DAY).toISOString();
                await watch(token, 'probe-show-k3x9qa', '1', twoMonthsAgo);
                await watch(token, 'probe-show-k3x9qa', '2');

                const body = activity(username);
                expect(body.months.bars).toHaveLength(6);
                const recent = body.months.bars[5];
                const older = body.months.bars[3];
                expect(recent.episodes).toBe(1);
                expect(older.episodes).toBe(1);
                // The tile counts the last 30 days, so the older episode is outside it.
                expect(body.ranges['30d'].tiles[1]).toMatchObject({ label: 'Episodes', value: '1' });
                expect(body.ranges['90d'].tiles[1]).toMatchObject({ label: 'Episodes', value: '2' });
        });

        it('leaves an empty account with zeroes and no NaN', async () => {
                const { token, username } = await signup();
                const body = activity(username);
                const text = JSON.stringify(body);

                expect(text).not.toMatch(/NaN|Infinity|undefined/);
                expect(body.allTime).toMatchObject({ episodes: 0, anime: 0, completed: 0, watchTime: '0m' });
                expect(body.top).toEqual([]);
                expect(body.genres).toEqual([]);
                expect(body.season).toBeNull();
                expect(body.year.cells.every((cell: { level: number }) => cell.level === 0)).toBe(true);
                expect(body.year.summary).toBe('0 active days · 0 episodes · 0 comments & posts');
        });
});
