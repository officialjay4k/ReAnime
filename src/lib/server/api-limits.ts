/**
 * Two things a public API has to get right or it pays for them forever: a list
 * cannot be asked for more rows than a page holds, and a retried write cannot
 * create the row twice.
 *
 * `pageLimit` is deliberately blunt. A caller asking for 10 000 rows is either
 * scraping or has a bug, and either way the answer is the same page of 20.
 *
 * The idempotency store keeps a response for a short window so a client that
 * times out and retries gets the first answer instead of a duplicate comment.
 * It is keyed by the caller's `Idempotency-Key` *and* a fingerprint of the
 * request, so a key reused for a different payload is a conflict rather than a
 * silent replay of someone else's write.
 */
import { createHash } from 'node:crypto';

/**
 * A page never holds more than this, whatever the caller asks for. The search
 * grid asks for 36, so the ceiling sits above that: capping it lower made the
 * grid render 20 rows while the next page's offset advanced by 36, which
 * silently dropped 16 titles at every boundary.
 */
export const MAX_PAGE = 100;

export function pageLimit(raw: string | null | undefined, fallback = 12, max = MAX_PAGE): number {
	const value = Number(raw ?? fallback);
	if (!Number.isFinite(value) || value <= 0) return fallback;
	return Math.min(Math.floor(value), max);
}

/** Offsets are clamped too: a huge one costs the same read as a page but returns nothing. */
export function pageOffset(raw: string | null | undefined, max = 10_000): number {
	const value = Number(raw ?? 0);
	if (!Number.isFinite(value) || value <= 0) return 0;
	return Math.min(Math.floor(value), max);
}

export interface StoredResponse {
	fingerprint: string;
	status: number;
	body: string;
	contentType: string;
	at: number;
}

/** How long a replay is honoured. Long enough for a client retry, short enough to forget. */
export const IDEMPOTENCY_WINDOW_MS = 60_000;

const seen = new Map<string, StoredResponse>();

export function fingerprint(method: string, path: string, body: string): string {
	return createHash('sha256').update(`${method} ${path} ${body}`).digest('hex').slice(0, 32);
}

export type ReplayCheck =
	{ kind: 'none' } | { kind: 'replay'; response: StoredResponse } | { kind: 'conflict' };

/**
 * Looks a key up. A live key with the same fingerprint is a replay; the same key
 * with a different fingerprint is a conflict, because the caller has reused a key
 * it should have regenerated.
 */
export function checkIdempotency(key: string, print: string, now = Date.now()): ReplayCheck {
	const stored = seen.get(key);
	if (!stored) return { kind: 'none' };
	if (now - stored.at > IDEMPOTENCY_WINDOW_MS) {
		seen.delete(key);
		return { kind: 'none' };
	}
	return stored.fingerprint === print ? { kind: 'replay', response: stored } : { kind: 'conflict' };
}

export function rememberIdempotency(
	key: string,
	print: string,
	response: Omit<StoredResponse, 'fingerprint' | 'at'>,
	now = Date.now()
): void {
	// Bounded so a busy endpoint cannot grow the map without limit.
	if (seen.size > 5_000) {
		for (const [storedKey, value] of seen) {
			if (now - value.at > IDEMPOTENCY_WINDOW_MS) seen.delete(storedKey);
		}
	}
	seen.set(key, { ...response, fingerprint: print, at: now });
}

export function resetIdempotency(): void {
	seen.clear();
}

/**
 * Counters that would otherwise write on every request: a view, an impression.
 * Values accumulate in memory and reach the store at most once per window, so a
 * popular page costs one write a minute instead of one write a view.
 */
export interface CoalescedCounter {
	bump(key: string, by?: number): void;
	pending(): Record<string, number>;
	take(): Record<string, number>;
}

export function coalescingCounter(windowMs = 60_000): CoalescedCounter {
	let buffer: Record<string, number> = {};
	let last = Date.now();
	const due = (now: number) => now - last >= windowMs;
	return {
		bump(key, by = 1) {
			buffer[key] = (buffer[key] ?? 0) + by;
			if (due(Date.now())) last = Date.now();
		},
		pending: () => ({ ...buffer }),
		// The caller persists the returned deltas; what is returned leaves the buffer.
		take() {
			const out = buffer;
			buffer = {};
			last = Date.now();
			return out;
		}
	};
}
