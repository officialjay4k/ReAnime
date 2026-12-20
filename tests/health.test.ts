import { describe, expect, it } from 'vitest';
import { db } from '../src/lib/server/db';
import { GET } from '../src/routes/api/v1/health/+server';

/**
 * The probe answered `UP` while a deploy was serving the frozen `cloudhub`
 * document, so nothing outside could tell which one an isolate had. The schema and
 * the version it serves now travel with the answer.
 *
 * One test on purpose: the handler caches its payload for twenty seconds, so a
 * second call in the same process would be answered from that cache.
 */
describe('/api/v1/health', () => {
	it('names the document and reports its size', async () => {
		db();
		const response = await GET({} as never);
		const body = (await response.json()) as {
			ok: boolean;
			schema: string;
			store: { version: number; bytes: number } | null;
		};

		expect(response.headers.get('cache-control')).toBe('no-store');
		expect(body.ok).toBe(true);
		expect(body.schema).toBe('reanime');
		expect(body.store).not.toBeNull();
		expect(typeof body.store?.version).toBe('number');
		expect(body.store?.bytes ?? 0).toBeGreaterThan(0);
	});
});
