import { describe, expect, it } from 'vitest';
import { prune, sweep } from '../src/lib/server/maintenance';

const DAY = 86_400_000;
// The pruner reads the real clock, so the fixtures are relative to it.
const now = Date.now();
const ago = (days: number) => new Date(now - days * DAY).toISOString();

const session = (token: string, days: number) => ({ token, user_id: 'u1', created_at: ago(days) });
const watch = (id: string, beatDays: number) => ({
	id,
	started_at: ago(beatDays + 1),
	last_beat_at: ago(beatDays)
});

describe('sweep', () => {
	it('drops sessions past the cookie lifetime and keeps the rest', () => {
		const doc = { sessions: [session('old', 40), session('fresh', 1)] };
		const report = sweep(doc, now);
		expect(doc.sessions.map((s) => s.token)).toEqual(['fresh']);
		expect(report.sessions).toBe(1);
	});

	it('keeps a session that is still inside the 30-day window', () => {
		const doc = { sessions: [session('a', 29), session('b', 0)] };
		expect(sweep(doc, now).sessions).toBe(0);
		expect(doc.sessions).toHaveLength(2);
	});

	it('keeps a session whose date cannot be read', () => {
		// A row with no readable date is not evidence of an expired session, and dropping
		// it would sign people out of accounts that predate the field.
		const doc = { sessions: [{ token: 'broken', user_id: 'u1', created_at: 'not a date' }] };
		expect(sweep(doc, now).sessions).toBe(0);
		expect(doc.sessions).toHaveLength(1);
	});

	it('drops an abandoned watch session and keeps a live one', () => {
		const doc = { watch_sessions: [watch('stale', 5), watch('live', 0)] };
		const report = sweep(doc, now);
		expect(doc.watch_sessions.map((s) => s.id)).toEqual(['live']);
		expect(report.watchSessions).toBe(1);
	});

	it('counts what it removed and stamps the run', () => {
		const doc = { sessions: [session('a', 90), session('b', 91)], watch_sessions: [watch('c', 9)] };
		const report = sweep(doc, now);
		expect(report.sessions).toBe(2);
		expect(report.watchSessions).toBe(1);
		expect(report.ranAt).toBe(new Date(now).toISOString());
		expect(report.prunedAtLoad).toHaveProperty('sessions');
	});

	it('leaves a clean document alone', () => {
		const doc = { sessions: [session('keep', 0)], watch_sessions: [watch('keep', 0)] };
		const report = sweep(doc, now);
		expect(report.sessions).toBe(0);
		expect(report.watchSessions).toBe(0);
		expect(doc.sessions).toHaveLength(1);
		expect(doc.watch_sessions).toHaveLength(1);
	});

	it('handles a document with no sessions at all', () => {
		const report = sweep({}, now);
		expect(report.sessions).toBe(0);
		expect(report.watchSessions).toBe(0);
	});
});

describe('prune against the live store', () => {
	it('returns the report shape and does not throw', () => {
		const report = prune();
		expect(typeof report.sessions).toBe('number');
		expect(typeof report.watchSessions).toBe('number');
		expect(Number.isFinite(Date.parse(report.ranAt))).toBe(true);
	});

	it('is idempotent', () => {
		prune();
		const second = prune();
		expect(second.sessions).toBe(0);
		expect(second.watchSessions).toBe(0);
	});
});
