import { db, flush, pruneDoc as pruneRows, pruneMetrics, save, type DB } from '$lib/server/db';

/**
 * The scheduled sweep, and a report of what it removed.
 *
 * The rules live in `prune()` in db.ts, which already runs on load and on save:
 * sessions older than the cookie, notifications past the per-user cap, old chat
 * lines, and abandoned watch sessions. Repeating them here would let two copies
 * drift, so this module measures the difference instead.
 */
export type MaintenanceReport = {
	sessions: number;
	watchSessions: number;
	ranAt: string;
	/** Rows the loader dropped since this isolate started, already gone from memory. */
	prunedAtLoad: { sessions: number; watchSessions: number };
};

type PrunableDoc = {
	sessions?: { token: string; user_id: string; created_at: string }[];
	watch_sessions?: { id: string; started_at: string; last_beat_at?: string }[];
};

export function sweep(doc: PrunableDoc, now = Date.now()): MaintenanceReport {
	const sessions = doc.sessions?.length ?? 0;
	const watchSessions = doc.watch_sessions?.length ?? 0;
	pruneRows(doc as DB);
	return {
		sessions: sessions - (doc.sessions?.length ?? 0),
		watchSessions: watchSessions - (doc.watch_sessions?.length ?? 0),
		ranAt: new Date(now).toISOString(),
		prunedAtLoad: { ...pruneMetrics }
	};
}

/** Sweep the live store, saving only when something changed. */
export function prune(): MaintenanceReport {
	const report = sweep(db());
	if (report.sessions || report.watchSessions) save();
	return report;
}

/** Sweep, then wait for the write to land so a cron run is not reported before it happened. */
export async function pruneAndFlush(): Promise<MaintenanceReport> {
	const report = prune();
	await flush();
	return report;
}
