import { describe, expect, it } from 'vitest';

import { dispatch } from '../src/lib/server/api';

/**
 * The observed reference payload names the week as `days[].items[]` with
 * `id/title/cover/airingAt/episode`. The page reads the richer `schedule` array,
 * so both have to describe the same week: a client written against the catalogue
 * must be able to read the endpoint without knowing which build answered.
 */
const get = async (query: string) => {
        const url = new URL(`http://127.0.0.1/api/v1/schedule${query}`);
        const response = await dispatch(new Request(url), url, {} as never);
        return (await response.json()) as {
                success: boolean;
                schedule: { date: string; episodes: { anime_id: string }[] }[];
                days: {
                        date: string;
                        items: { id: string; title: string; cover: string; airingAt: number; episode: number | null }[];
                }[];
        };
};

describe('/api/v1/schedule', () => {
        it('carries the observed days[] shape alongside the page payload', async () => {
                const body = await get('');

                expect(body.success).not.toBe(false);
                expect(Array.isArray(body.days)).toBe(true);
                expect(body.days.length).toBe(body.schedule.length);

                const day = body.days[0];
                expect(day.date).toBe(body.schedule[0].date);
                expect(day.items.length).toBe(body.schedule[0].episodes.length);

                const item = day.items[0];
                expect(item.id).toBe(body.schedule[0].episodes[0].anime_id);
                expect(typeof item.title).toBe('string');
                expect(item.title.length).toBeGreaterThan(0);
                expect(item.cover).toMatch(/^https?:\/\//);
                expect(Number.isInteger(item.airingAt)).toBe(true);
                expect(item.airingAt).toBeGreaterThan(1_600_000_000);
        });

        it('answers the slim variant with the same days[]', async () => {
                const body = await get('?slim=1');

                expect(Array.isArray(body.days)).toBe(true);
                expect(body.days[0].items.length).toBeGreaterThan(0);
                expect(body.days[0].items[0].airingAt).toBeGreaterThan(1_600_000_000);
        });
});
