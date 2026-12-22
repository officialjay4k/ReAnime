import { describe, it, expect } from 'vitest';
import { call } from './helpers/api';

type Row = Record<string, any>;
const days = (body: any): Row[] => body.schedule ?? [];

const mondayOf = (date: Date) => {
        const day = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
        day.setUTCDate(day.getUTCDate() - ((day.getUTCDay() + 6) % 7));
        return day.toISOString().slice(0, 10);
};

describe('schedule payload', () => {
        it('serves the week that contains today, not a stale snapshot key', async () => {
                const { status, body } = await call(null, '/schedule?slim=1');
                expect(status).toBe(200);
                expect(body.week_start).toBe(mondayOf(new Date()));
                expect(days(body)[0].date).toBe(body.week_start);
        });

        it('steps forward a week at a time', async () => {
                const { body } = await call(null, '/schedule?slim=1&week=1');
                const next = new Date(`${mondayOf(new Date())}T00:00:00Z`);
                next.setUTCDate(next.getUTCDate() + 7);
                expect(body.week_start).toBe(next.toISOString().slice(0, 10));
        });

        it('keeps the synopsis on slim rows so the card can print it', async () => {
                const { body } = await call(null, '/schedule?slim=1');
                const rows = days(body).flatMap((d: Row) => d.episodes ?? []);
                expect(rows.length).toBeGreaterThan(0);
                const withText = rows.filter((r: Row) => (r.description ?? '').trim().length > 0);
                expect(withText.length).toBeGreaterThan(rows.length / 2);
                expect(Object.keys(rows[0])).toContain('description');
                expect(Object.keys(rows[0])).toContain('subbed');
        });

        it('keeps the title and cover compression the page relies on', async () => {
                const { body } = await call(null, '/schedule?slim=1');
                const row = days(body)[0].episodes[0];
                expect(Object.keys(row.cover_image).sort()).toEqual(['large', 'medium']);
                // Duplicate and empty title variants are dropped; a distinct one survives.
                const values = Object.values(row.title as Record<string, string>);
                expect(new Set(values).size).toBe(values.length);
                for (const value of values) expect(value.trim()).not.toBe('');
                const withEnglish = days(body)
                        .flatMap((d: Row) => d.episodes ?? [])
                        .find((r: Row) => r.title?.english);
                expect(withEnglish).toBeDefined();
                expect(withEnglish.title).not.toHaveProperty('user_preferred');
        });
});
